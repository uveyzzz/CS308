package com.cs308.store.user;

/** The values the users.gender column accepts (its CHECK in V1). Optional on every account. */
public enum Gender {
    FEMALE,
    MALE,
    OTHER,
    PREFER_NOT_TO_SAY;

    /** For @Pattern on requests: one of the values, or empty to remove it. */
    public static final String PATTERN = "|FEMALE|MALE|OTHER|PREFER_NOT_TO_SAY";

    /** Empty or blank means "no gender". Call only on values that passed PATTERN. */
    public static Gender fromRequest(String value) {
        return value == null || value.isBlank() ? null : Gender.valueOf(value);
    }
}
