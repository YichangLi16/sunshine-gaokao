package local.check;

import java.sql.DriverManager;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class Application {
    public static void main(String[] args) { SpringApplication.run(Application.class, args); }

    @GetMapping("/environment-check")
    public Map<String, Object> check() throws Exception {
        try (var connection = DriverManager.getConnection(
                "jdbc:mysql://127.0.0.1:3306/gaokao_dev?connectionTimeZone=Asia/Shanghai",
                "gaokao_app", System.getenv("CHECK_DB_PASSWORD"))) {
            connection.setAutoCommit(false);
            try (var statement = connection.createStatement()) {
                statement.execute("CREATE TEMPORARY TABLE env_check (id INT PRIMARY KEY, label VARCHAR(64))");
                statement.executeUpdate("INSERT INTO env_check VALUES (1, '环境验证成功')");
                try (var rows = statement.executeQuery("SELECT label FROM env_check WHERE id=1")) {
                    if (!rows.next() || !"环境验证成功".equals(rows.getString(1))) {
                        throw new IllegalStateException("UTF-8 database roundtrip failed");
                    }
                }
            }
            connection.rollback();
            return Map.of("ok", true, "java", System.getProperty("java.version"),
                    "mysql", connection.getMetaData().getDatabaseProductVersion(),
                    "database", connection.getCatalog(), "utf8Roundtrip", true);
        }
    }
}
