package com.cs308.store.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

/** SCRUM-78: which product image addresses are accepted. */
class ImageAddressValidatorTest {

    private final ImageAddressValidator validator = new ImageAddressValidator();

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {
            "   ",
            "https://images.unsplash.com/photo-1521572163474?auto=format&w=900",
            "HTTPS://cdn.example.com/shirts/linen.jpg",
            "  https://cdn.example.com/a.png  ",
            "/images/products/linen-shirt.jpg",
            "/images/products/summer/linen_shirt.v2.webp"
    })
    void acceptsHttpsAndOurOwnFolder(String address) {
        assertThat(validator.isValid(address, null)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "javascript:alert(1)",
            "data:image/png;base64,iVBORw0KGgo=",
            "file:///etc/passwd",
            "http://cdn.example.com/a.jpg",
            "ftp://cdn.example.com/a.jpg",
            "//evil.example.com/a.jpg",
            "linen-shirt.jpg",
            "/images/other/a.jpg",
            "/images/products/",
            "/images/products/../../secret.txt",
            "/images/products/%2E%2E/secret.txt",
            "/images/products/a b.jpg",
            "/images/products/a<script>.jpg",
            "/images/products\\..\\a.jpg",
            "https://cdn.example.com/../a.jpg",
            "https://cdn.example.com/a b.jpg",
            "https://user@evil.example.com/a.jpg",
            "https:///a.jpg",
            "https://"
    })
    void refusesEverythingElse(String address) {
        assertThat(validator.isValid(address, null)).isFalse();
    }
}
