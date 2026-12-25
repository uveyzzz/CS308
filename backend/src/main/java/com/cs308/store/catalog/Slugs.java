package com.cs308.store.catalog;

import java.util.Locale;
import java.util.function.Predicate;

/**
 * Turns a name into the readable part of a URL (SCRUM-65), e.g. "Keten Gömlek" -> "keten-gomlek".
 * The same rule V4 used for the first categories, plus the Turkish letters.
 */
final class Slugs {

    private Slugs() {
    }

    static String from(String name) {
        String folded = name.trim()
                .replace('ç', 'c').replace('Ç', 'c')
                .replace('ğ', 'g').replace('Ğ', 'g')
                .replace('ı', 'i').replace('İ', 'i')
                .replace('ö', 'o').replace('Ö', 'o')
                .replace('ş', 's').replace('Ş', 's')
                .replace('ü', 'u').replace('Ü', 'u')
                .toLowerCase(Locale.ROOT);
        String slug = folded.replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        return slug.isEmpty() ? "item" : slug;
    }

    /**
     * The first of base, base-2, base-3 ... that is not taken. Slugs are unique in the table, and
     * two products can have the same name.
     */
    static String unique(String base, int maxLength, Predicate<String> taken) {
        String trimmed = cut(base, maxLength);
        String slug = trimmed;
        for (int n = 2; taken.test(slug); n++) {
            String suffix = "-" + n;
            slug = cut(base, maxLength - suffix.length()) + suffix;
        }
        return slug;
    }

    private static String cut(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max).replaceAll("-+$", "");
    }
}
