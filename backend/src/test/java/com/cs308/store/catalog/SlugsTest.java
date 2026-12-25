package com.cs308.store.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;

import org.junit.jupiter.api.Test;

/** SCRUM-65: URL slugs made from product and category names. */
class SlugsTest {

    @Test
    void turkishLettersAndSpacesBecomePlainAscii() {
        assertThat(Slugs.from("  Keten Gömlek – Şık  ")).isEqualTo("keten-gomlek-sik");
        assertThat(Slugs.from("İPEK Eşarp")).isEqualTo("ipek-esarp");
    }

    @Test
    void aNameWithNoLettersStillGetsASlug() {
        assertThat(Slugs.from("!!!")).isEqualTo("item");
    }

    @Test
    void aTakenSlugGetsANumber() {
        Set<String> taken = Set.of("basic-tee", "basic-tee-2");

        assertThat(Slugs.unique("basic-tee", 220, taken::contains)).isEqualTo("basic-tee-3");
        assertThat(Slugs.unique("linen-shirt", 220, taken::contains)).isEqualTo("linen-shirt");
    }

    @Test
    void aLongSlugIsCutToTheColumnSizeEvenWithItsNumber() {
        String base = "a".repeat(130);

        assertThat(Slugs.unique(base, 120, s -> false)).hasSize(120);
        assertThat(Slugs.unique(base, 120, s -> s.equals("a".repeat(120)))).isEqualTo("a".repeat(118) + "-2");
    }
}
