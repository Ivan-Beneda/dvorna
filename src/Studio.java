import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.*;
import java.time.*;
import java.util.HexFormat;
import java.util.Map;
import java.util.StringJoiner;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/** A single-room studio. All public times are wall-clock times in Bratislava. */
public final class Studio {
    static final ZoneId ZONE = ZoneId.of("Europe/Bratislava");
    static final int WINDOW = 42;
    static final int HOLD = 600;
    static final Pattern FORM = Pattern.compile(
        "action=(book|cancel|check|move)&day=([0-9]{4}-[0-9]{2}-[0-9]{2})" +
        "&start=(8|10|12|14|16|18)&hours=([248])&code=([a-f0-9]{32})" +
        "(?:&to=([0-9]{4}-[0-9]{2}-[0-9]{2})&at=(8|10|12|14|16|18)" +
        "&duration=([248])&until=([1-9][0-9]{9}))?");
    static final Pattern RECOVERY = Pattern.compile("action=locate&code=([a-f0-9]{32})&until=([1-9][0-9]{9})");

    // One active hold per proof prevents a delayed retry from resurrecting an
    // old start. The corresponding SQLite and D1 queries use the same order.
    static final String RESERVE = """
        INSERT INTO studio_holds(day, start, hours, claim, expires)
        SELECT * FROM (
          SELECT ? AS day, ? AS start, ? AS hours, ? AS claim, ? AS expires
        ) AS wish
        WHERE NOT EXISTS (
          SELECT 1 FROM studio_holds AS h
          WHERE h.expires > ? AND (
            h.claim = wish.claim OR
            (h.day = wish.day AND h.start < wish.start + wish.hours AND h.start + h.hours > wish.start)
          )
        )
        ON CONFLICT(day, start) DO UPDATE SET
          hours = excluded.hours, claim = excluded.claim, expires = excluded.expires
        WHERE studio_holds.expires <= ?
        """;
    static final String MOVE = """
        INSERT INTO studio_holds(day, start, hours, claim, expires)
        SELECT ?, ?, ?, src.claim, src.expires
        FROM studio_holds AS src
        WHERE src.day = ? AND src.start = ? AND src.hours = ? AND src.claim = ?
          AND src.expires = ? AND src.expires > ?
          AND NOT EXISTS (
            SELECT 1 FROM studio_holds AS h
            WHERE h.expires > ? AND (h.day <> src.day OR h.start <> src.start)
              AND (h.claim = src.claim OR (h.day = ? AND h.start < ? AND h.start + h.hours > ?))
          )
        ON CONFLICT(day, start) DO UPDATE SET
          hours = excluded.hours, claim = excluded.claim, expires = excluded.expires
        WHERE studio_holds.expires <= ?
          OR (studio_holds.claim = excluded.claim AND studio_holds.expires = excluded.expires)
        """;
    static final String RELEASE_SOURCE = """
        UPDATE studio_holds SET expires = 0
        WHERE changes() = 1 AND day = ? AND start = ? AND hours = ? AND claim = ?
          AND expires = ? AND (day <> ? OR start <> ?)
        """;
    static final String LOCATE = """
        SELECT day, start, hours, expires FROM studio_holds
        WHERE claim = ? AND expires = ? AND expires > ? LIMIT 2
        """;
    static final String LIST = """
        SELECT day, start, hours FROM studio_holds
        WHERE day > ? AND day <= ? AND expires > ? ORDER BY day, start
        """;
    static final String CANCEL = "UPDATE studio_holds SET expires = 0 WHERE day = ? AND start = ? AND hours = ? AND claim = ? AND expires > ?";
    static final String LOOKUP = "SELECT expires FROM studio_holds WHERE day = ? AND start = ? AND hours = ? AND claim = ? AND expires > ?";
    private final String url;
    private static final Map<String,String> ASSETS = Map.of(
        "index.html", "text/html;charset=utf-8",
        "app.js", "text/javascript;charset=utf-8",
        "booking.js", "text/javascript;charset=utf-8",
        "style.css", "text/css;charset=utf-8",
        "images/studio.webp", "image/webp",
        "fonts/IBMPlexSans-Regular.ttf", "font/ttf",
        "fonts/IBMPlexSans-SemiBold.ttf", "font/ttf"
    );

    Studio(Path file) throws SQLException, IOException {
        Files.createDirectories(file.toAbsolutePath().getParent());
        url = "jdbc:sqlite:" + file.toAbsolutePath();
        try (var db = open(); var q = db.createStatement()) {
            q.execute("PRAGMA journal_mode=WAL");
            q.execute(Files.readString(Path.of("schema.sql")));
        }
    }

    private Connection open() throws SQLException {
        var db = DriverManager.getConnection(url);
        try (var q = db.createStatement()) { q.execute("PRAGMA busy_timeout=10000"); }
        catch (SQLException failure) { db.close(); throw failure; }
        return db;
    }

    record Pause(int start, int hours, String kind) {
        boolean overlaps(int at, int duration) {
            return at < start + hours && at + duration > start;
        }
    }

    /** Fictional studio policy in local wall time. No customer data or holiday feed. */
    static Pause exception(LocalDate day) {
        int n = day.getDayOfMonth();
        return switch (day.getDayOfWeek()) {
            case TUESDAY -> n <= 7 ? new Pause(8, 4, "equipment") : null;
            case THURSDAY -> n >= 8 && n <= 14 ? new Pause(14, 4, "backdrop") : null;
            case WEDNESDAY -> n + 7 > day.lengthOfMonth() ? new Pause(8, 12, "service") : null;
            default -> null;
        };
    }

    static boolean blocked(String value, int start, int hours) {
        var pause = exception(LocalDate.parse(value));
        return pause != null && pause.overlaps(start, hours);
    }

    record Request(String action, String day, int start, int hours, String claim,
                   String to, int at, int duration, long expected) {
        static void verify(LocalDate today, String date, int start, int hours, boolean future) {
            LocalDate day = LocalDate.parse(date);
            // A 23:59 reservation can still be checked, moved or released after midnight.
            LocalDate first = future ? today.plusDays(1) : today;
            if (day.isBefore(first) || day.isAfter(today.plusDays(WINDOW)) ||
                    day.getDayOfWeek() == DayOfWeek.MONDAY || start + hours > 20)
                throw new IllegalArgumentException();
        }

        static String proof(String code) {
            try {
                byte[] key = MessageDigest.getInstance("SHA-256").digest(
                    code.getBytes(StandardCharsets.US_ASCII));
                return HexFormat.of().formatHex(key);
            } catch (NoSuchAlgorithmException impossible) { throw new AssertionError(impossible); }
        }

        static Request parse(String form, Instant now) {
            var recover = RECOVERY.matcher(form);
            if (recover.matches())
                return new Request("locate", null, 0, 0, proof(recover.group(1)), null, 0, 0,
                    Long.parseLong(recover.group(2)));
            var m = FORM.matcher(form);
            if (!m.matches() || m.group(1).equals("move") != (m.group(6) != null))
                throw new IllegalArgumentException();
            LocalDate today = now.atZone(ZONE).toLocalDate();
            String action = m.group(1), day = m.group(2), to = m.group(6);
            int start = Integer.parseInt(m.group(3)), hours = Integer.parseInt(m.group(4));
            verify(today, day, start, hours, action.equals("book"));
            String claim = proof(m.group(5));
            if (to == null) return new Request(action, day, start, hours, claim, null, 0, 0, 0);
            int at = Integer.parseInt(m.group(7)), duration = Integer.parseInt(m.group(8));
            verify(today, to, at, duration, true);
            return new Request(action, day, start, hours, claim, to, at, duration, Long.parseLong(m.group(9)));
        }
    }

    record Answer(int status, String json) {}

    static PreparedStatement query(Connection db, String sql, Object... args) throws SQLException {
        var q = db.prepareStatement(sql);
        try {
            for (int i = 0; i < args.length; i++) q.setObject(i+1, args[i]);
            return q;
        } catch (SQLException failure) { q.close(); throw failure; }
    }

    String availability(Instant now) throws SQLException {
        var today = now.atZone(ZONE).toLocalDate();
        var rows = new StringJoiner(",", "[", "]");
        try (var db = open(); var q = query(db, LIST, today.toString(),
                today.plusDays(WINDOW).toString(), now.getEpochSecond()); var result = q.executeQuery()) {
            while (result.next()) rows.add("[\"" + result.getString(1) + "\"," +
                result.getInt(2) + "," + result.getInt(3) + "]");
        }
        var exceptions = new StringJoiner(",", "[", "]");
        for (int i = 1; i <= WINDOW; i++) {
            var day = today.plusDays(i);
            var pause = exception(day);
            if (pause != null) exceptions.add("[\"" + day + "\"," + pause.start + "," +
                pause.hours + ",\"" + pause.kind + "\"]");
        }
        return "{\"today\":\"" + today + "\",\"now\":" + now.getEpochSecond() +
            ",\"days\":" + WINDOW + ",\"exceptions\":" + exceptions + ",\"busy\":" + rows + "}";
    }

    static final Answer MISSING = new Answer(404, "{\"error\":\"not_found\"}");
    static final Answer OCCUPIED = new Answer(409, "{\"error\":\"occupied\"}");
    static final Answer CLOSED = new Answer(409, "{\"error\":\"closed\"}");

    static Answer locate(Connection db, Request request, long now) throws SQLException {
        try (var q = query(db, LOCATE, request.claim, request.expected, now); var rows = q.executeQuery()) {
            if (!rows.next()) return MISSING;
            String day = rows.getString(1);
            int start = rows.getInt(2), hours = rows.getInt(3);
            // Older callers could reuse one proof. Do not guess which slot they meant.
            if (rows.next()) return MISSING;
            if (request.action.equals("move") &&
                    !(day.equals(request.to) && start == request.at && hours == request.duration)) {
                if (day.equals(request.day) && start == request.start && hours == request.hours)
                    return OCCUPIED;
                return MISSING;
            }
            return new Answer(200, "{\"day\":\"" + day + "\",\"start\":" + start +
                ",\"hours\":" + hours + ",\"until\":" + request.expected + "}");
        }
    }

    static Answer move(Connection db, Request r, long now) throws SQLException {
        if (blocked(r.to, r.at, r.duration)) return CLOSED;
        // The first statement is a guarded write. The target can overlap the
        // source, but never a neighbour. Both changes commit as one unit.
        db.setAutoCommit(false);
        try {
            int written;
            try (var q = query(db, MOVE, r.to, r.at, r.duration, r.day, r.start, r.hours, r.claim,
                    r.expected, now, now, r.to, r.at + r.duration, r.at, now)) {
                written = q.executeUpdate();
            }
            try (var q = query(db, RELEASE_SOURCE, r.day, r.start, r.hours, r.claim, r.expected, r.to, r.at)) {
                int released = q.executeUpdate();
                if (written == 1 && (!r.to.equals(r.day) || r.at != r.start) && released != 1)
                    throw new SQLException("Incomplete move");
            }
            var answer = locate(db, r, now);
            if (written == 1 && answer.status != 200) throw new SQLException("Unconfirmed move");
            db.commit();
            return answer;
        } catch (SQLException failure) {
            db.rollback();
            throw failure;
        }
    }

    Answer apply(String form, Instant instant) throws SQLException {
        Request r;
        try { r = Request.parse(form, instant); }
        catch (IllegalArgumentException | DateTimeException bad) {
            return new Answer(400, "{\"error\":\"invalid_request\"}");
        }
        long now = instant.getEpochSecond(), until = now + HOLD;
        try (var db = open()) {
            if (r.action.equals("locate")) return locate(db, r, now);
            if (r.action.equals("move")) return move(db, r, now);
            if (r.action.equals("cancel")) {
                try (var q = query(db, CANCEL, r.day, r.start, r.hours, r.claim, now)) {
                    return q.executeUpdate() == 1 ? new Answer(200, "{\"until\":0}")
                        : new Answer(404, "{\"error\":\"not_found\"}");
                }
            }
            // One atomic SQL write evaluates overlap and takes the interval. Competing
            // writers cannot both observe an empty interval and then insert it.
            if (r.action.equals("book")) {
                if (blocked(r.day, r.start, r.hours)) return CLOSED;
                try (var q = query(db, RESERVE, r.day, r.start, r.hours, r.claim, until, now, now)) {
                    if (q.executeUpdate() == 1) return new Answer(201, "{\"until\":" + until + "}");
                }
            }
            // An identical retry can recover a lost successful response without extending the hold.
            try (var q = query(db, LOOKUP, r.day, r.start, r.hours, r.claim, now);
                    var rows = q.executeQuery()) {
                if (rows.next()) return new Answer(200, "{\"until\":" + rows.getLong(1) + "}");
            }
            return r.action.equals("check") ? new Answer(404, "{\"error\":\"not_found\"}")
                : new Answer(409, "{\"error\":\"occupied\"}");
        }
    }

    static void send(HttpExchange ex, int code, String mime, byte[] bytes) throws IOException {
        var headers = ex.getResponseHeaders();
        headers.set("Content-Type", mime);
        headers.set("Cache-Control", "no-store");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'self'; base-uri 'none'");
        ex.sendResponseHeaders(code, bytes.length);
        ex.getResponseBody().write(bytes);
    }

    static void json(HttpExchange ex, int status, String json) throws IOException {
        send(ex, status, "application/json;charset=utf-8", json.getBytes(StandardCharsets.UTF_8));
    }

    void serve(HttpExchange ex) throws IOException, SQLException {
        String path = ex.getRequestURI().getPath(), method = ex.getRequestMethod();
        if (path.equals("/api/booking")) {
            if (method.equals("GET")) {
                json(ex, 200, availability(Instant.now()));
                return;
            }
            if (!method.equals("POST")) { json(ex, 405, "{}"); return; }
            var h = ex.getRequestHeaders();
            if (!"1".equals(h.getFirst("X-Studio-Action")) ||
                    "cross-site".equals(h.getFirst("Sec-Fetch-Site"))) { json(ex, 403, "{}"); return; }
            if (!"application/x-www-form-urlencoded".equals(h.getFirst("Content-Type"))) {
                json(ex, 415, "{}"); return;
            }
            byte[] body = ex.getRequestBody().readNBytes(193);
            if (body.length > 192) { json(ex, 413, "{}"); return; }
            var result = apply(new String(body, StandardCharsets.US_ASCII), Instant.now());
            json(ex, result.status, result.json);
            return;
        }
        String asset = path.equals("/") ? "index.html" : path.substring(1);
        if (!method.equals("GET") || !ASSETS.containsKey(asset)) { json(ex, 404, "{}"); return; }
        send(ex, 200, ASSETS.get(asset), Files.readAllBytes(Path.of("web", asset)));
    }

    static HttpServer listen(Path file, int port) throws SQLException, IOException {
        Studio studio = new Studio(file);
        var http = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 32);
        http.createContext("/", ex -> {
            try (ex) {
                try { studio.serve(ex); }
                catch (SQLException problem) { json(ex, 503, "{\"error\":\"unavailable\"}"); }
            }
        });
        http.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        http.start();
        return http;
    }

    public static void main(String[] args) throws Exception {
        int port = args.length == 0 ? 8181 : Integer.parseInt(args[0]);
        var http = listen(Path.of("data/studio.db"), port);
        System.out.println("Dvorná studio ready at http://127.0.0.1:" + http.getAddress().getPort() + "/");
    }
}
