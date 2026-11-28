package com.musicapp.jam.security;

import com.musicapp.auth.repository.UserRepository;
import com.musicapp.auth.service.JwtService;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class JamStompAuthInterceptor implements ChannelInterceptor {

    private static final int EVENTS_PER_SECOND = 5;

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final Map<String, Bucket> sessionBuckets = new ConcurrentHashMap<>();

    public JamStompAuthInterceptor(JwtService jwtService, UserRepository userRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null) return message;

        StompCommand command = accessor.getCommand();
        if (StompCommand.CONNECT.equals(command)) {
            String authHeader = accessor.getFirstNativeHeader("Authorization");
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                throw new MessageDeliveryException("Missing Bearer token on STOMP CONNECT");
            }
            String token = authHeader.substring(7).trim();
            JamPrincipal principal = authenticateToken(token);
            accessor.setUser(principal);
        } else if (StompCommand.SEND.equals(command)) {
            if (!(accessor.getUser() instanceof JamPrincipal)) {
                throw new MessageDeliveryException("Unauthenticated STOMP session");
            }
            String sessionId = accessor.getSessionId();
            if (sessionId != null) {
                Bucket bucket = sessionBuckets.computeIfAbsent(sessionId, k -> createBucket());
                if (!bucket.tryConsume(1)) {
                    throw new MessageDeliveryException("Rate limit exceeded (max 5 events/sec)");
                }
            }
        }
        return message;
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        sessionBuckets.remove(event.getSessionId());
    }

    private JamPrincipal authenticateToken(String token) {
        try {
            Claims claims = jwtService.parseAnyTokenClaims(token);
            String typ = claims.get("typ", String.class);
            if ("jam_guest".equals(typ)) {
                String guestId = claims.getSubject();
                String displayName = claims.get("displayName", String.class);
                String jamCode = claims.get("jamCode", String.class);
                if (guestId == null || displayName == null || jamCode == null) {
                    throw new MessageDeliveryException("Invalid jam guest token");
                }
                return new JamPrincipal(guestId, displayName, true, jamCode);
            }

            UUID userId = UUID.fromString(claims.getSubject());
            String displayName = userRepository.findById(userId)
                    .map(u -> u.getDisplayName())
                    .orElseThrow(() -> new MessageDeliveryException("User not found"));
            return new JamPrincipal(userId.toString(), displayName, false, null);
        } catch (JwtException | IllegalArgumentException ex) {
            throw new MessageDeliveryException("Invalid or expired STOMP token");
        }
    }

    private static Bucket createBucket() {
        Bandwidth limit = Bandwidth.builder()
                .capacity(EVENTS_PER_SECOND)
                .refillGreedy(EVENTS_PER_SECOND, Duration.ofSeconds(1))
                .build();
        return Bucket.builder().addLimit(limit).build();
    }
}
