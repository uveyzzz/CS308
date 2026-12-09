package com.cs308.store.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.Base64;

import org.junit.jupiter.api.Test;

class TaxIdConverterTest {

    private static final String KEY = Base64.getEncoder().encodeToString(new byte[32]);
    private static final String OTHER_KEY = Base64.getEncoder().encodeToString(filled(32, (byte) 7));

    private final TaxIdConverter converter = new TaxIdConverter(KEY);

    private static byte[] filled(int length, byte value) {
        byte[] bytes = new byte[length];
        Arrays.fill(bytes, value);
        return bytes;
    }

    @Test
    void decryptingGivesBackTheTaxId() {
        String stored = converter.convertToDatabaseColumn("12345678901");

        assertThat(converter.convertToEntityAttribute(stored)).isEqualTo("12345678901");
    }

    @Test
    void theDatabaseNeverSeesTheTaxIdItself() {
        String stored = converter.convertToDatabaseColumn("12345678901");

        assertThat(stored).doesNotContain("12345678901");
    }

    @Test
    void theSameTaxIdLooksDifferentEveryTime() {
        assertThat(converter.convertToDatabaseColumn("12345678901"))
                .isNotEqualTo(converter.convertToDatabaseColumn("12345678901"));
    }

    @Test
    void nullStaysNull() {
        assertThat(converter.convertToDatabaseColumn(null)).isNull();
        assertThat(converter.convertToEntityAttribute(null)).isNull();
    }

    @Test
    void aChangedValueFailsInsteadOfReturningWrongData() {
        byte[] bytes = Base64.getDecoder().decode(converter.convertToDatabaseColumn("12345678901"));
        bytes[bytes.length - 1] ^= 1;
        String changed = Base64.getEncoder().encodeToString(bytes);

        assertThatThrownBy(() -> converter.convertToEntityAttribute(changed))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageNotContaining("12345678901");
    }

    @Test
    void anotherKeyCannotReadIt() {
        String stored = converter.convertToDatabaseColumn("12345678901");

        assertThatThrownBy(() -> new TaxIdConverter(OTHER_KEY).convertToEntityAttribute(stored))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void aKeyThatIsNot32BytesStopsTheStart() {
        String shortKey = Base64.getEncoder().encodeToString(new byte[16]);

        assertThatThrownBy(() -> new TaxIdConverter(shortKey)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new TaxIdConverter("not base64!")).isInstanceOf(IllegalStateException.class);
    }
}
