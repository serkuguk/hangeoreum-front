import java.sql.DriverManager;
import org.flywaydb.core.Flyway;

class RecoverDb {
    public static void main(String[] args) throws Exception {
        String url = System.getenv("DB_URL")
                + "?connectTimeout=5&logServerErrorDetail=false&options=-c%20lock_timeout=10s";
        String user = System.getenv("DB_USERNAME");
        String password = System.getenv("DB_PASSWORD");
        String readOnlyUrl = url + "%20-c%20default_transaction_read_only=on";

        try (var connection = DriverManager.getConnection(readOnlyUrl, user, password);
             var statement = connection.createStatement();
             var result = statement.executeQuery("""
                 SELECT pg_get_userbyid(datdba) = current_user
                     AND (SELECT pg_get_userbyid(nspowner) = current_user
                          FROM pg_namespace WHERE nspname = 'public')
                 FROM pg_database WHERE datname = current_database()
                 """)) {
            if (!result.next() || !result.getBoolean(1)) {
                throw new IllegalStateException("Expected the recovery role to own the database and public schema.");
            }
        }

        var config = Flyway.configure()
                .locations("filesystem:BOOT-INF/classes/db/migration")
                .schemas("public")
                .createSchemas(false)
                .baselineOnMigrate(false)
                .cleanDisabled(true)
                .skipDefaultCallbacks(true)
                .validateMigrationNaming(true)
                .ignoreMigrationPatterns("*:pending");
        var check = config.dataSource(readOnlyUrl, user, password).load();
        check.validate();
        for (var migration : check.info().pending()) {
            System.out.println(migration.getScript());
        }
        if (args[0].equals("apply")) {
            config.dataSource(url, user, password).group(true).load().migrate();
            config.dataSource(readOnlyUrl, user, password).ignoreMigrationPatterns("").load().validate();
        }
    }
}
