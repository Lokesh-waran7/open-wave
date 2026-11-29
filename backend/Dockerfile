# Multi-stage build for Render Free Web Service (Java 17)
FROM maven:3.9-eclipse-temurin-17-alpine AS build
WORKDIR /app

COPY pom.xml .
RUN mvn -B -q dependency:go-offline

COPY src ./src
RUN mvn -B package -DskipTests

FROM eclipse-temurin:17-jre-alpine
WORKDIR /app

RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

COPY --from=build /app/target/music-backend-*.jar app.jar

EXPOSE 10000
ENTRYPOINT ["java", "-XX:+UseSerialGC", "-Xmx384m", "-jar", "app.jar"]
