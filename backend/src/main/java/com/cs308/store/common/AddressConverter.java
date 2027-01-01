package com.cs308.store.common;

import org.springframework.stereotype.Component;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/**
 * Encrypts an address on its way into the database and decrypts it on the way out (requirement 17,
 * SCRUM-83). The encryption is the one of TaxIdConverter, with the same key.
 *
 * An encrypted address starts with "enc:". Addresses saved before SCRUM-83 are plain text without
 * it, and they are returned as they are, so old rows can always be read. V17 encrypts them once.
 *
 * The database cannot search or sort by these columns. Use it on a field with
 * @Convert(converter = AddressConverter.class).
 */
@Component
@Converter
public class AddressConverter implements AttributeConverter<String, String> {

    static final String PREFIX = "enc:";

    private final TaxIdConverter encryption;

    public AddressConverter(TaxIdConverter encryption) {
        this.encryption = encryption;
    }

    @Override
    public String convertToDatabaseColumn(String address) {
        return address == null ? null : PREFIX + encryption.convertToDatabaseColumn(address);
    }

    @Override
    public String convertToEntityAttribute(String stored) {
        if (stored == null || !isEncrypted(stored)) {
            return stored;
        }
        return encryption.convertToEntityAttribute(stored.substring(PREFIX.length()));
    }

    static boolean isEncrypted(String stored) {
        return stored.startsWith(PREFIX);
    }
}
