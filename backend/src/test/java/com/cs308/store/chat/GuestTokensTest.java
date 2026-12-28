package com.cs308.store.chat;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** SCRUM-72: the secret that lets a guest back into their chat. */
class GuestTokensTest {

    @Test
    void tokensAreLongRandomAndUrlSafe() {
        String token = GuestTokens.newToken();

        assertThat(token).hasSize(43).matches("[A-Za-z0-9_-]+");
        assertThat(GuestTokens.newToken()).isNotEqualTo(token);
    }

    @Test
    void onlyTheSameTokenMatchesItsHash() {
        String token = GuestTokens.newToken();
        String hash = GuestTokens.hash(token);

        assertThat(hash).hasSize(64).isNotEqualTo(token);
        assertThat(GuestTokens.matches(token, hash)).isTrue();
        assertThat(GuestTokens.matches(GuestTokens.newToken(), hash)).isFalse();
        assertThat(GuestTokens.matches(null, hash)).isFalse();
        assertThat(GuestTokens.matches(" ", hash)).isFalse();
        assertThat(GuestTokens.matches(token, null)).isFalse();
    }
}
