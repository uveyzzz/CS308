package com.cs308.store.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Base64;

import org.junit.jupiter.api.Test;

/** SCRUM-83: addresses are stored encrypted, and the old plain ones can still be read. */
class AddressConverterTest {

    private static final String KEY = Base64.getEncoder().encodeToString(new byte[32]);
    private static final String ADDRESS = "Çiçek Sokak 5, Tuzla, İstanbul";

    private final AddressConverter converter = new AddressConverter(new TaxIdConverter(KEY));

    @Test
    void decryptingGivesBackTheAddress() {
        String stored = converter.convertToDatabaseColumn(ADDRESS);

        assertThat(converter.convertToEntityAttribute(stored)).isEqualTo(ADDRESS);
    }

    @Test
    void theDatabaseNeverSeesTheAddressAndNeverTheSameValueTwice() {
        String stored = converter.convertToDatabaseColumn(ADDRESS);

        assertThat(stored).startsWith("enc:").doesNotContain("Tuzla");
        assertThat(converter.convertToDatabaseColumn(ADDRESS)).isNotEqualTo(stored);
    }

    @Test
    void anOldPlainAddressIsStillReadable() {
        assertThat(converter.convertToEntityAttribute(ADDRESS)).isEqualTo(ADDRESS);
    }

    @Test
    void nullStaysNull() {
        assertThat(converter.convertToDatabaseColumn(null)).isNull();
        assertThat(converter.convertToEntityAttribute(null)).isNull();
    }

    @Test
    void aBrokenValueFailsInsteadOfBeingShown() {
        assertThatThrownBy(() -> converter.convertToEntityAttribute("enc:AAAA"))
                .isInstanceOf(IllegalStateException.class);
    }
}
