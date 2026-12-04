package com.cs308.store.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;

/**
 * Turns on @Async. Methods marked with it run on Spring Boot's shared task executor instead of the
 * request thread; the invoice email (SCRUM-38) is the first user.
 */
@Configuration
@EnableAsync
public class AsyncConfig {
}
