import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

public class StudioTest {
    static int checks;
    static final Instant NOW = Instant.parse("2026-03-26T23:11:00Z");
    static final String DAY = "2026-03-29";
    static void expect(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
        checks++;
    }

    static String form(String action, String day, int start, int hours, int token) {
        return "action=" + action + "&day=" + day + "&start=" + start +
            "&hours=" + hours + "&code=" + String.format("%032x", token);
    }

    static String move(String booking, String day, int start, int hours, long until) {
        return booking.replace("action=book", "action=move") + "&to=" + day + "&at=" + start +
            "&duration=" + hours + "&until=" + until;
    }

    static String find(int token, long until) {
        return "action=locate&code=" + String.format("%032x", token) + "&until=" + until;
    }

    static String check(String booking) {
        return booking.replace("action=book", "action=check");
    }

    static void changes(Studio s) throws Exception {
        long until = NOW.getEpochSecond() + Studio.HOLD;
        String src = form("book", DAY, 8, 4, 41), dst = form("book", DAY, 10, 4, 41);
        String move = move(src, DAY, 10, 4, until);
        expect(move.length() <= 192, "fits form limit");
        var snapshot = s.availability(NOW);
        expect(snapshot.contains("[\"2026-04-07\",8,4,\"equipment\"]"), "first Tuesday");
        expect(snapshot.contains("[\"2026-04-09\",14,4,\"backdrop\"]"), "second Thursday");
        expect(snapshot.contains("[\"2026-04-29\",8,12,\"service\"]"), "last Wednesday");
        expect(Studio.exception(java.time.LocalDate.parse("2028-02-23")).hours() == 12, "leap year");
        expect(Studio.exception(java.time.LocalDate.parse("2028-02-16")) == null, "normal Wednesday");
        for (String invalid : new String[]{src.replace("book", "move"), move.replace("move", "book"),
                move + "&until=" + until, move(src, "2026-03-27", 8, 2, until),
                move(src, "2026-03-30", 8, 2, until), move(src, "2026-04-31", 8, 2, until),
                move(src, "2026-05-09", 8, 2, until), move(src, DAY, 10, 6, until),
                move(src, DAY, 16, 8, until), move(src, DAY, 9, 2, until), move + "\n",
                find(41, until) + "&x=1", find(41, 0), find(41, until).replace("&code=", "&id=")})
            expect(s.apply(invalid, NOW).status() == 400, "strict move or locate");
        expect(s.apply(form("book", "2026-04-07", 10, 4, 61), NOW).equals(Studio.CLOSED), "partial closure");
        expect(s.apply(form("book", "2026-04-07", 12, 8, 61), NOW).status() == 201, "opens at noon");
        expect(s.apply(form("book", "2026-04-09", 8, 8, 62), NOW).equals(Studio.CLOSED), "spans closure");
        expect(s.apply(form("book", "2026-04-09", 10, 4, 62), NOW).status() == 201, "ends at closure");
        expect(s.apply(form("book", "2026-04-09", 18, 2, 63), NOW).status() == 201, "starts after closure");
        expect(s.apply(form("book", "2026-04-29", 18, 2, 64), NOW).equals(Studio.CLOSED), "day off");

        expect(s.apply(src, NOW).status() == 201, "hold to move");
        expect(s.apply(move(src, "2026-04-29", 10, 2, until), NOW).equals(Studio.CLOSED), "move into closure");
        expect(s.apply(move(src, DAY, 10, 4, until + 1), NOW).equals(Studio.MISSING), "expiry mismatch");
        expect(s.apply(move(form("book", DAY, 8, 4, 43), DAY, 10, 4, until), NOW).equals(Studio.MISSING),
            "different owner");
        expect(s.apply(find(43, until), NOW).equals(Studio.MISSING), "no lookup by another proof");
        expect(s.apply(find(41, until - 1), NOW).equals(Studio.MISSING), "wrong expected expiry");
        String neighbour = form("book", DAY, 12, 2, 42);
        expect(s.apply(neighbour, NOW).status() == 201, "neighbour");
        expect(s.apply(move, NOW).equals(Studio.OCCUPIED), "new time occupied");
        expect(s.apply(check(src), NOW).status() == 200, "source kept");
        expect(s.apply(check(neighbour), NOW).status() == 200, "neighbour kept");
        expect(s.apply(neighbour.replace("book", "cancel"), NOW).status() == 200, "release neighbour");
        var result = s.apply(move, NOW.plusSeconds(5));
        expect(result.status() == 200 && result.json().contains("\"until\":" + until), "self overlap without renewal");
        expect(s.apply(find(41, until), NOW.plusSeconds(30)).equals(result), "recover committed response");
        expect(s.apply(move, NOW.plusSeconds(31)).equals(result), "idempotent retry");
        expect(s.apply(check(src), NOW.plusSeconds(32)).status() == 404, "old slot no longer owned");
        expect(s.apply(src, NOW.plusSeconds(33)).equals(Studio.OCCUPIED), "late book cannot recreate source");
        expect(s.apply(src.replace("book", "cancel"), NOW.plusSeconds(34)).equals(Studio.MISSING), "stale release");
        expect(s.apply(check(dst), NOW.plusSeconds(35)).status() == 200, "new slot preserved");
        expect(s.apply(move(dst, DAY, 10, 8, until), NOW.plusSeconds(36)).status() == 200, "extend in place");
        var extended = form("book", DAY, 10, 8, 41);
        expect(s.apply(move(extended, DAY, 10, 2, until), NOW.plusSeconds(37)).status() == 200, "shorten in place");
        var shorter = form("book", DAY, 10, 2, 41);
        expect(s.apply(check(shorter), NOW.plusSeconds(38)).status() == 200, "shorter duration");
        var alternate = move(shorter, "2026-04-09", 8, 2, until);
        expect(s.apply(alternate, NOW.plusSeconds(599)).status() == 200, "different day");
        expect(s.apply(alternate, NOW.plusSeconds(600)).status() == 404, "expired cannot move");
        expect(s.apply(find(41, until), NOW.plusSeconds(600)).status() == 404, "expired cannot recover");
        expect(s.apply(form("book", DAY, 10, 8, 55), NOW.plusSeconds(600)).status() == 201, "old key reusable");
        expect(s.apply(move(form("book",DAY,10,8,55), "2026-04-09", 8, 2, until+600),
            NOW.plusSeconds(601)).status() == 200, "expired destination reusable");
        Instant night = Instant.parse("2026-10-24T21:59:40Z");
        String sunday = form("book", "2026-10-25", 10, 4, 99);
        expect(s.apply(sunday, night).status() == 201, "DST night");
        expect(s.apply(move(sunday, "2026-10-25", 14, 4, night.getEpochSecond()+600),
            night.plusSeconds(50)).status() == 400, "no move into today");
        expect(s.apply(move(sunday, "2026-10-27", 10, 4, night.getEpochSecond()+600),
            night.plusSeconds(55)).status() == 200, "move after local midnight");
    }

    static int[] race(Studio s, ArrayList<String> forms) throws Exception {
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var gate = new CountDownLatch(1);
            var results = new ArrayList<Future<Integer>>();
            for (String candidate : forms) {
                results.add(pool.submit(() -> {
                    gate.await();
                    return s.apply(candidate, NOW).status();
                }));
            }
            int[] codes = new int[results.size()];
            gate.countDown();
            for (int i = 0; i < codes.length; ++i) codes[i] = results.get(i).get(15, TimeUnit.SECONDS);
            return codes;
        }
    }

    static void racingMoves(Studio s) throws Exception {
        long until = NOW.getEpochSecond() + Studio.HOLD;
        var sources = new ArrayList<String>();
        var moves = new ArrayList<String>();
        LocalDate day = LocalDate.parse("2026-03-31");
        while (sources.size() < 24) {
            if (day.getDayOfWeek().getValue() != 1 && !Studio.blocked(day.toString(), 8, 2)) {
                String booking = form("book", day.toString(), 8, 2, sources.size() + 200);
                expect(s.apply(booking, NOW).status() == 201, "race fixture");
                moves.add(move(booking, DAY, 10, 4, until));
                sources.add(booking);
            }
            day = day.plusDays(1);
        }
        int[] codes = race(s, moves);
        int winners = 0;
        for (int i = 0; i < codes.length; ++i) {
            if (codes[i] == 200) ++winners;
            else expect(codes[i] == 409, "competing move reported a conflict");
            expect(s.apply(check(sources.get(i)), NOW).status() == (codes[i] == 200 ? 404 : 200),
                "only winner relinquished original");
        }
        expect(winners == 1, "one winner among 24 movers");
        System.out.println("Concurrent movers: 1 winner, 23 original slots retained");
        String shared = form("book","2026-03-28", 8, 2, 250);
        expect(s.apply(shared, NOW).status() == 201, "shared source");
        var tabs = new ArrayList<String>();
        tabs.add(move(shared, DAY, 14, 4, until));
        tabs.add(move(shared, DAY, 18, 2, until));
        codes = race(s, tabs);
        expect((codes[0] == 200 && codes[1] == 404) || (codes[1] == 200 && codes[0] == 404),
            "only one destination per original");
        expect(s.apply(find(250, until), NOW).status() == 200, "unique target after concurrent edits");
        var mixed = new ArrayList<String>();
        int original = codes[0] == 200 ? 14 : 18, hours = codes[0] == 200 ? 4 : 2;
        String source = form("book", DAY, original, hours, 250);
        mixed.add(move(source, "2026-03-28", 10, 8, until));
        for (int i=0; i<23; i++) mixed.add(form("book", "2026-03-28", 14, 2, 300+i));
        codes = race(s, mixed);
        winners = 0;
        for (int code : codes) {
            if (code == 200 || code == 201) winners++;
            else expect(code == 409, "mixed conflict");
        }
        expect(winners == 1, "one winner among new holds and a mover");
        expect(s.apply(check(source), NOW).status() == (codes[0] == 200 ? 404 : 200), "mixed source");
        System.out.println("Move against 23 overlapping new holds: 1 winner, no duplicate");
    }

    public static void main(String[] args) throws Exception {
        Path path = Files.createTempDirectory("dvorna-test-").resolve("studio.db");
        if (args.length == 1 && args[0].equals("browser")) {
            var http = Studio.listen(path, 0);
            try {
                System.out.println("http://127.0.0.1:" + http.getAddress().getPort() + "/");
                System.in.read();
            } finally { http.stop(0); }
            return;
        }
        Studio x = new Studio(path);
        expect(x.availability(NOW).contains("2026-03-27"), "zone near midnight");
        String booking = form("book", DAY, 10, 4, 1);
        for (String invalid : new String[]{booking + "&extra=1", booking.substring(0,80),
            form("book","2026-03-27",12,2,1), form("book","2026-03-30",12,2,1),
            form("book","2026-05-09",12,2,1), form("book","2026-04-31",12,2,1),
            form("book",DAY,11,2,1), form("book",DAY,18,4,1), form("book",DAY,8,7,1),
            form("change",DAY,8,2,1)}) {
            expect(x.apply(invalid,NOW).status() == 400, "validation");
        }
        var a = x.apply(booking,NOW);
        expect(a.status() == 201, "first");
        expect(x.apply(booking,NOW.plusSeconds(5)).json().equals(a.json()), "idempotent");
        expect(x.apply(form("book",DAY,8,4,2),NOW).status() == 409, "overlap left");
        expect(x.apply(form("book",DAY,12,4,2),NOW).status() == 409, "overlap right");
        expect(x.apply(form("book",DAY,8,8,2),NOW).status() == 409, "encloses");
        expect(x.apply(form("book",DAY,8,2,2),NOW).status() == 201, "adjacent left");
        expect(x.apply(form("book",DAY,14,2,2),NOW).status() == 409, "one active hold per proof");
        expect(x.apply(form("book",DAY,14,2,6),NOW).status() == 201, "adjacent right");
        expect(x.apply(form("cancel",DAY,10,4,2),NOW).status() == 404, "wrong code");
        expect(x.apply(form("cancel",DAY,10,2,1),NOW).status() == 404, "wrong duration");
        expect(x.apply(form("check",DAY,10,4,1),NOW).status() == 200, "owner");
        expect(!x.availability(NOW).contains("0000000"), "code omitted");
        Studio reopened = new Studio(path);
        expect(reopened.availability(NOW).contains("[\"" + DAY + "\",10,4]"), "persistent");
        expect(x.apply(form("cancel",DAY,10,4,1),NOW).status() == 200, "release");
        expect(x.apply(form("book",DAY,10,4,3),NOW).status() == 201, "reuse");
        expect(x.availability(NOW.plusSeconds(600)).contains("\"busy\":[]"), "expiration");
        expect(x.apply(form("book",DAY,10,8,4),NOW.plusSeconds(600)).status() == 201, "replace expired");
        expect(x.apply(form("cancel",DAY,10,4,3),NOW.plusSeconds(601)).status() == 404, "stale code");

        // Booking Tuesday at 23:59 on a Monday crosses the local day boundary in CEST.
        Instant late = Instant.parse("2026-03-30T21:59:55Z");
        Instant after = late.plusSeconds(10);
        String tuesday = "2026-03-31";
        expect(x.apply(form("book", tuesday, 8, 2, 5), late).status() == 201, "before midnight");
        expect(x.apply(form("book", tuesday, 8, 2, 5), after).status() == 400, "no same day booking");
        expect(!x.availability(after).contains("[\"" + tuesday), "today not available");
        expect(x.apply(form("check", tuesday, 8, 2, 5), after).status() == 200, "overnight check");
        expect(x.apply(form("cancel", tuesday, 8, 2, 5), after).status() == 200, "overnight release");
        expect(x.apply(form("check", tuesday, 8, 2, 5), after).status() == 404, "released");
        expect(x.apply(form("check", tuesday, 8, 2, 5), after.plusSeconds(86400)).status() == 400, "past date");

        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var gate = new CountDownLatch(1);
            var results = new ArrayList<Future<Integer>>();
            for (int i=0;i<24;i++) {
                String candidate = form("book","2026-04-02",8+2*(i%3),8,i+100);
                results.add(pool.submit(() -> {
                    gate.await();
                    return x.apply(candidate,NOW).status();
                }));
            }
            int won = 0, rejected = 0;
            gate.countDown();
            for (var result : results) {
                int status = result.get(15, TimeUnit.SECONDS);
                if (status == 201) won++;
                if (status == 409) rejected++;
            }
            expect(won == 1 && rejected == 23, "overlap race");
            System.out.println("Concurrent writers: " + won + " winner, " + rejected + " conflicts");
        }
        changes(new Studio(path.resolveSibling("changes.db")));
        racingMoves(new Studio(path.resolveSibling("concurrency.db")));
        System.out.println("Checks passed: "+checks);
    }
}
