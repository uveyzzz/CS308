package com.cs308.store.common;

import java.util.List;
import java.util.Map;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.springframework.stereotype.Component;

/**
 * Migration V17 (SCRUM-83): encrypts the addresses that were saved as plain text before
 * AddressConverter. It is written in Java, not SQL, because the key is only known to the backend.
 * Flyway reads the version from the class name and runs it once, in one transaction.
 */
@Component
public class V17__EncryptAddresses extends BaseJavaMigration {

    private final AddressConverter addresses;
    private final TaxIdConverter taxIds;

    public V17__EncryptAddresses(AddressConverter addresses, TaxIdConverter taxIds) {
        this.addresses = addresses;
        this.taxIds = taxIds;
    }

    @Override
    public void migrate(Context context) {
        // Flyway's own connection, so this is part of its transaction. Flyway closes it, not we.
        encrypt(new JdbcTemplate(new SingleConnectionDataSource(context.getConnection(), true)));
    }

    void encrypt(JdbcTemplate jdbc) {
        checkKey(jdbc);
        encryptColumn(jdbc, "orders", "shipping_address");
        encryptColumn(jdbc, "orders", "billing_address");
        encryptColumn(jdbc, "users", "home_address");
        encryptColumn(jdbc, "users", "billing_address");
    }

    /**
     * Someone with another TAX_ID_KEY than the rest of the team would make every address on the
     * shared database unreadable for the others. So the key must first open a tax ID that is
     * already there. If it cannot, this throws: nothing is changed and the backend does not start.
     */
    private void checkKey(JdbcTemplate jdbc) {
        jdbc.queryForList("SELECT tax_id FROM users WHERE tax_id IS NOT NULL ORDER BY id LIMIT 1", String.class)
                .forEach(taxIds::convertToEntityAttribute);
    }

    /** The table and column names are the constants above, never user input. */
    private void encryptColumn(JdbcTemplate jdbc, String table, String column) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, " + column + " AS address FROM " + table + " WHERE " + column + " IS NOT NULL");
        for (Map<String, Object> row : rows) {
            String address = (String) row.get("address");
            if (!AddressConverter.isEncrypted(address)) {
                jdbc.update("UPDATE " + table + " SET " + column + " = ? WHERE id = ?",
                        addresses.convertToDatabaseColumn(address), row.get("id"));
            }
        }
    }
}
