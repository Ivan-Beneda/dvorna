import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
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
        expect(x.apply(form("book",DAY,14,2,2),NOW).status() == 201, "adjacent right");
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
                String candidate = form("book","2026-04-02",8+2*(i%3),8,i+1);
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
        System.out.println("Checks passed: "+checks);
    }
}
