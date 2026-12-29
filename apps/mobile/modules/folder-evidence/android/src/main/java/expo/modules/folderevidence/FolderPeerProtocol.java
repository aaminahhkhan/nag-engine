package expo.modules.folderevidence;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.UUID;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Wire-compatible with folderPeerCrypto.ts. No raw persisted keys or Android dependencies. */
public final class FolderPeerProtocol {
    private static final Pattern ID = Pattern.compile("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");
    private static final Pattern CODE = Pattern.compile("[0-9a-f]{64}");
    private FolderPeerProtocol() {}
    public static void validateId(String value) {
        if (value == null || !ID.matcher(value).matches()) throw new IllegalArgumentException("Invalid device identity.");
    }
    private static byte[] utf8(String s) { return s.getBytes(StandardCharsets.UTF_8); }
    private static byte[] sha(byte[] data) throws Exception { return MessageDigest.getInstance("SHA-256").digest(data); }
    public static String hex(byte[] data) {
        char[] chars = new char[data.length * 2];
        final String alphabet = "0123456789abcdef";
        for (int i = 0; i < data.length; i++) {
            chars[i * 2] = alphabet.charAt((data[i] & 255) >> 4);
            chars[i * 2 + 1] = alphabet.charAt(data[i] & 15);
        }
        return new String(chars);
    }
    private static byte[] unhex(String s) {
        byte[] raw = new byte[s.length()/2];
        for (int i=0;i<raw.length;i++) raw[i]=(byte)Integer.parseInt(s.substring(i*2,i*2+2),16);
        return raw;
    }
    private static byte[] hmac(SecretKey key, byte[] data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(key);
        return mac.doFinal(data);
    }
    private static byte[] expand(byte[] prk, String label) throws Exception {
        byte[] info = utf8(label);
        byte[] input = Arrays.copyOf(info,info.length+1);
        input[info.length]=1;
        return hmac(new SecretKeySpec(prk,"HmacSHA256"),input);
    }
    public static final class Invitation implements AutoCloseable {
        public final String pairId;
        public final String joinProof;
        private final byte[] aes;
        private Invitation(String pairId, String joinProof, byte[] aes) {
            this.pairId=pairId; this.joinProof=joinProof; this.aes=aes;
        }
        /** The caller imports this into Android Keystore, never returns it to JS. */
        public SecretKey aesKeyForImport() { return new SecretKeySpec(aes,"AES"); }
        @Override public void close() { Arrays.fill(aes,(byte)0); }
    }
    public static Invitation derive(String owner, String code) throws Exception {
        validateId(owner);
        if (code == null || !CODE.matcher(code).matches()) throw new IllegalArgumentException("Invalid invitation.");
        byte[] id = Arrays.copyOf(sha(utf8("lifequest-peer-id-v1:"+owner+":"+code)),16);
        id[6]=(byte)((id[6]&15)|64); id[8]=(byte)((id[8]&63)|128);
        java.nio.ByteBuffer buffer=java.nio.ByteBuffer.wrap(id);
        String pairId=new UUID(buffer.getLong(),buffer.getLong()).toString();
        byte[] material=unhex(code),prk=null,proof=null;
        try {
            prk=hmac(new SecretKeySpec(utf8("lifequest-peer-v1:"+owner+":"+pairId),"HmacSHA256"),material);
            proof=expand(prk,"invitation-proof");
            return new Invitation(pairId,hex(proof),expand(prk,"snapshot-aes-gcm"));
        } finally {
            Arrays.fill(material,(byte)0);
            if(prk!=null)Arrays.fill(prk,(byte)0);
            if(proof!=null)Arrays.fill(proof,(byte)0);
        }
    }
    public static String deviceProof(SecretKey proofKey,String owner,String pairId,String deviceId) throws Exception {
        validateId(owner); validateId(pairId); validateId(deviceId);
        return hex(hmac(proofKey,utf8("lifequest-peer-device-v1:"+owner+":"+pairId+":"+deviceId)));
    }
    public static byte[] open(SecretKey key, String owner,String pairId,String scopeId,String messageId,long sequence,byte[] combined) throws Exception {
        validateId(owner);validateId(pairId);validateId(scopeId);validateId(messageId);
        if(sequence<1 || sequence>1000000000L || combined==null || combined.length<29 || combined.length>16412)
            throw new IllegalArgumentException("Invalid ciphertext.");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Arrays.copyOf(combined,12)));
        cipher.updateAAD(utf8("LifeQuest paired folder v1:"+owner+":"+pairId+":"+scopeId+":"+messageId+":"+sequence));
        return cipher.doFinal(combined,12,combined.length-12);
    }
}
