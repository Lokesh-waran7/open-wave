package com.musicapp.auth.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class LoginThrottleService {

    private static final int MAX_FAILED_ATTEMPTS = 5;

    private final Cache<String, AtomicInteger> failedAttempts = Caffeine.newBuilder()
            .expireAfterWrite(Duration.ofMinutes(5))
            .maximumSize(10_000)
            .build();

    public boolean isBlocked(String email) {
        if (email == null) return false;
        AtomicInteger count = failedAttempts.getIfPresent(normalize(email));
        return count != null && count.get() >= MAX_FAILED_ATTEMPTS;
    }

    public void recordFailure(String email) {
        if (email == null) return;
        String key = normalize(email);
        AtomicInteger counter = failedAttempts.get(key, k -> new AtomicInteger(0));
        if (counter != null) {
            counter.incrementAndGet();
        }
    }

    public void clear(String email) {
        if (email != null) {
            failedAttempts.invalidate(normalize(email));
        }
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase();
    }
}
