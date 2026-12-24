package uk.co.neoragdoll.chat;

import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpRequest;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KDF;
import javax.crypto.KeyAgreement;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.HKDFParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** One Web Push message: encrypted for one browser (RFC 8291) and signed with this server's own key (RFC 8292). */
final class WebPush {
    private static final String CONTACT = "https://server.neoragdoll.co.uk";
    private static final Duration KEEP_TRYING = Duration.ofMinutes(10);   // "someone joined" is old news after that
    private static final int RECORD_SIZE = 4096;
    private static final SecureRandom RANDOM = new SecureRandom();

    /** This server's identity towards the push services, in base64url. */
    record Keys(String publicKey, String privateKey) {
    }

    private WebPush() {
    }

    static Keys newKeys() throws GeneralSecurityException {
        KeyPair pair = newPair();
        return new Keys(encode(point((ECPublicKey) pair.getPublic())), encode(pair.getPrivate().getEncoded()));
    }

    static boolean valid(String browserKey, String secret) {
        try {
            byte[] key = decode(browserKey);
            return key.length == 65 && key[0] == 4 && decode(secret).length == 16;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    static HttpRequest request(Keys keys, PushService.Browser browser, byte[] message) throws GeneralSecurityException {
        URI endpoint = URI.create(browser.endpoint());
        return HttpRequest.newBuilder(endpoint)
            .timeout(Duration.ofSeconds(20))
            .header("TTL", String.valueOf(KEEP_TRYING.toSeconds()))
            .header("Urgency", "high")
            .header("Content-Type", "application/octet-stream")
            .header("Content-Encoding", "aes128gcm")
            .header("Authorization", "vapid t=" + token(keys, endpoint) + ", k=" + keys.publicKey())
            .POST(HttpRequest.BodyPublishers.ofByteArray(encrypt(browser, message)))
            .build();
    }

    private static String token(Keys keys, URI endpoint) throws GeneralSecurityException {
        String audience = endpoint.getScheme() + "://" + endpoint.getAuthority();
        long expires = Instant.now().plus(Duration.ofHours(12)).getEpochSecond();
        String unsigned = encode("{\"typ\":\"JWT\",\"alg\":\"ES256\"}") + "."
            + encode("{\"aud\":\"" + audience + "\",\"exp\":" + expires + ",\"sub\":\"" + CONTACT + "\"}");
        PrivateKey key = KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(decode(keys.privateKey())));
        Signature signature = Signature.getInstance("SHA256withECDSAinP1363Format");
        signature.initSign(key);
        signature.update(unsigned.getBytes(StandardCharsets.US_ASCII));
        return unsigned + "." + encode(signature.sign());
    }

    private static byte[] encrypt(PushService.Browser browser, byte[] message) throws GeneralSecurityException {
        byte[] theirs = decode(browser.key());
        KeyPair once = newPair();
        byte[] ours = point((ECPublicKey) once.getPublic());

        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(once.getPrivate());
        agreement.doPhase(publicKey(theirs), true);
        byte[] shared = derive(agreement.generateSecret(), decode(browser.secret()), concat(ascii("WebPush: info\0"), theirs, ours), 32);

        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,
            new SecretKeySpec(derive(shared, salt, ascii("Content-Encoding: aes128gcm\0"), 16), "AES"),
            new GCMParameterSpec(128, derive(shared, salt, ascii("Content-Encoding: nonce\0"), 12)));
        byte[] locked = cipher.doFinal(concat(message, new byte[] {2}));   // 2 marks the last record

        return ByteBuffer.allocate(16 + 4 + 1 + ours.length + locked.length)
            .put(salt).putInt(RECORD_SIZE).put((byte) ours.length).put(ours).put(locked).array();
    }

    private static byte[] derive(byte[] secret, byte[] salt, byte[] info, int length) throws GeneralSecurityException {
        return KDF.getInstance("HKDF-SHA256").deriveData(HKDFParameterSpec.ofExtract().addIKM(secret).addSalt(salt).thenExpand(info, length));
    }

    private static KeyPair newPair() throws GeneralSecurityException {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"), RANDOM);
        return generator.generateKeyPair();
    }

    private static PublicKey publicKey(byte[] point) throws GeneralSecurityException {
        AlgorithmParameters curve = AlgorithmParameters.getInstance("EC");
        curve.init(new ECGenParameterSpec("secp256r1"));
        ECPoint where = new ECPoint(new BigInteger(1, Arrays.copyOfRange(point, 1, 33)), new BigInteger(1, Arrays.copyOfRange(point, 33, 65)));
        return KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(where, curve.getParameterSpec(ECParameterSpec.class)));
    }

    /** The key as browsers write it: 4, then x and y as 32 bytes each. */
    private static byte[] point(ECPublicKey key) {
        byte[] out = new byte[65];
        out[0] = 4;
        put(key.getW().getAffineX(), out, 1);
        put(key.getW().getAffineY(), out, 33);
        return out;
    }

    private static void put(BigInteger number, byte[] out, int at) {
        byte[] bytes = number.toByteArray();   // can have a zero in front, or be short
        int length = Math.min(bytes.length, 32);
        System.arraycopy(bytes, bytes.length - length, out, at + 32 - length, length);
    }

    private static byte[] concat(byte[]... parts) {
        ByteBuffer out = ByteBuffer.allocate(Arrays.stream(parts).mapToInt(part -> part.length).sum());
        for (byte[] part : parts) out.put(part);
        return out.array();
    }

    private static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    private static String encode(String text) {
        return encode(ascii(text));
    }

    private static String encode(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static byte[] decode(String text) {
        return Base64.getUrlDecoder().decode(text);
    }
}
