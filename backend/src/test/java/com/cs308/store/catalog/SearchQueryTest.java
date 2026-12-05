package com.cs308.store.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/**
 * SCRUM-30: the search query in ProductRepository must fold the text the same way SearchText folds
 * what the user typed, or "GÖMLEK" in the database would not match a search for "gömlek".
 * The tests run without a database, so they read the query itself. (The query was also run once on
 * PostgreSQL with Turkish names and descriptions while writing these tests; see the SCRUM-30 PR.)
 */
class SearchQueryTest {

    /** translate(<column>, '<from>', '<to>') in the query. */
    private static final Pattern TRANSLATE = Pattern.compile("translate', ([a-z.]+), '([^']*)', '([^']*)'");

    private record Translate(String column, String from, String to) {
    }

    private static List<Translate> translations() {
        Matcher matcher = TRANSLATE.matcher(ProductRepository.SEARCH_MATCH);
        List<Translate> found = new ArrayList<>();
        while (matcher.find()) {
            found.add(new Translate(matcher.group(1), matcher.group(2), matcher.group(3)));
        }
        return found;
    }

    @Test
    void searchLooksInTheNameAndTheDescription() {
        assertThat(translations()).extracting(Translate::column).containsExactly("p.name", "d.description");
    }

    @Test
    void theDatabaseFoldsTurkishLettersTheSameWayAsSearchText() {
        assertThat(translations()).isNotEmpty();
        for (Translate translate : translations()) {
            // Every letter the database replaces becomes the letter SearchText.fold makes of it.
            assertThat(translate.from().length()).isEqualTo(translate.to().length());
            assertThat(SearchText.fold(translate.from())).isEqualTo(translate.to());
        }
    }

    @Test
    void theDatabaseHandlesEveryTurkishCapitalAndEveryFormOfI() {
        for (Translate translate : translations()) {
            assertThat(translate.from()).contains("Ç", "Ğ", "İ", "I", "Ö", "Ş", "Ü", "ı");
        }
    }

    @Test
    void searchDoesNotHideOutOfStockProducts() {
        // Requirement 7: out-of-stock products are still found. Only deactivated ones are hidden.
        assertThat(ProductRepository.SEARCH_MATCH.toLowerCase(Locale.ROOT)).doesNotContain("stock");
        assertThat(ProductRepository.SEARCH_MATCH).contains("p.active = true");
    }

    @Test
    void theEscapeCharacterMatchesTheOneSearchTextUses() {
        assertThat(ProductRepository.SEARCH_MATCH).contains("ESCAPE '" + SearchText.ESCAPE + "'");
    }
}
