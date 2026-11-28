package com.musicapp.jam.security;

import com.musicapp.auth.repository.UserRepository;
import com.musicapp.auth.service.JwtService;
import com.musicapp.jam.service.JamService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JamStompAuthInterceptorTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private JamService jamService;
    @Mock
    private MessageChannel channel;

    private JwtService jwtService;
    private JamStompAuthInterceptor interceptor;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService("test-only-64-byte-hmac-sha-secret-key-for-unit-and-integration-tests-123456", 900);
        interceptor = new JamStompAuthInterceptor(jwtService, userRepository, jamService);
    }

    @Test
    void subscribe_rejectsNonParticipantAndArbitraryTopics() {
        JamPrincipal guest = new JamPrincipal("guest-1", "Guest", true, "K7P2QX");

        // Arbitrary topic
        StompHeaderAccessor badTopic = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        badTopic.setSessionId("s1");
        badTopic.setUser(guest);
        badTopic.setDestination("/topic/admin");
        Message<?> badTopicMsg = MessageBuilder.createMessage(new byte[0], badTopic.getMessageHeaders());

        assertThatThrownBy(() -> interceptor.preSend(badTopicMsg, channel))
                .isInstanceOf(MessageDeliveryException.class);

        // Another Jam code
        when(jamService.isParticipant("OTHER9", guest)).thenReturn(false);
        StompHeaderAccessor otherJam = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        otherJam.setSessionId("s1");
        otherJam.setUser(guest);
        otherJam.setDestination("/topic/jam/OTHER9");
        Message<?> otherJamMsg = MessageBuilder.createMessage(new byte[0], otherJam.getMessageHeaders());

        assertThatThrownBy(() -> interceptor.preSend(otherJamMsg, channel))
                .isInstanceOf(MessageDeliveryException.class);
    }

    @Test
    void subscribe_allowsParticipant_andDisconnectRemovesParticipant() {
        JamPrincipal guest = new JamPrincipal("guest-1", "Guest", true, "K7P2QX");
        when(jamService.isParticipant("K7P2QX", guest)).thenReturn(true);

        StompHeaderAccessor sub = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        sub.setSessionId("sess-42");
        sub.setUser(guest);
        sub.setDestination("/topic/jam/K7P2QX");
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], sub.getMessageHeaders());

        Message<?> result = interceptor.preSend(msg, channel);
        assertThat(result).isNotNull();

        interceptor.onDisconnect(new SessionDisconnectEvent(this, msg, "sess-42", CloseStatus.NORMAL));
        verify(jamService).handleDisconnect("K7P2QX", "guest-1");
    }
}
