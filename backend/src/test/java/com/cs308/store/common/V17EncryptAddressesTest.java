package com.cs308.store.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;

/** SCRUM-83: the migration that encrypts the addresses saved before it. */
class V17EncryptAddressesTest {

    private final TaxIdConverter taxIds = new TaxIdConverter(key((byte) 0));
    private final AddressConverter addresses = new AddressConverter(taxIds);
    private final V17__EncryptAddresses migration = new V17__EncryptAddresses(addresses, taxIds);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);

    private static String key(byte value) {
        byte[] bytes = new byte[32];
        Arrays.fill(bytes, value);
        return Base64.getEncoder().encodeToString(bytes);
    }

    @Test
    void plainAddressesAreEncryptedAndEncryptedOnesAreLeftAlone() {
        given(jdbc.queryForList(contains("shipping_address"))).willReturn(List.of(
                Map.of("id", 1L, "address", "Tuzla, Istanbul"),
                Map.of("id", 2L, "address", addresses.convertToDatabaseColumn("Kadikoy, Istanbul"))));

        migration.encrypt(jdbc);

        ArgumentCaptor<Object> stored = ArgumentCaptor.forClass(Object.class);
        verify(jdbc, times(1)).update(anyString(), any(Object.class), any());
        verify(jdbc).update(eq("UPDATE orders SET shipping_address = ? WHERE id = ?"), stored.capture(), eq(1L));
        assertThat((String) stored.getValue()).startsWith("enc:");
        assertThat(addresses.convertToEntityAttribute((String) stored.getValue())).isEqualTo("Tuzla, Istanbul");
    }

    @Test
    void aKeyThatCannotOpenTheStoredTaxIdsChangesNothing() {
        String taxIdOfTheTeam = new TaxIdConverter(key((byte) 7)).convertToDatabaseColumn("12345678901");
        given(jdbc.queryForList(contains("tax_id"), eq(String.class))).willReturn(List.of(taxIdOfTheTeam));
        given(jdbc.queryForList(contains("shipping_address"))).willReturn(List.of(
                Map.of("id", 1L, "address", "Tuzla, Istanbul")));

        assertThatThrownBy(() -> migration.encrypt(jdbc))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("TAX_ID_KEY");
        verify(jdbc, never()).update(anyString(), any(Object.class), any());
    }
}
