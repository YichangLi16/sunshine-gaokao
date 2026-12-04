package cn.liaoning.gaokao.service;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.*;
import java.util.*;
public final class Passwords {
 private static final SecureRandom RNG=new SecureRandom();
 public static String token(){byte[] b=new byte[24];RNG.nextBytes(b);return Base64.getUrlEncoder().withoutPadding().encodeToString(b);}
 public static String hash(String password){return encode(password,token(),600000);}
 private static String encode(String password,String salt,int rounds){try{PBEKeySpec spec=new PBEKeySpec(password.toCharArray(),salt.getBytes(java.nio.charset.StandardCharsets.UTF_8),rounds,256);byte[] key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();spec.clearPassword();return "pbkdf2-sha256$"+rounds+"$"+salt+"$"+Base64.getEncoder().encodeToString(key);}catch(Exception e){throw new IllegalStateException("Password hashing unavailable",e);}}
 public static boolean matches(String password,String stored){try{String[] s=stored.split("\\$");if(s.length!=4||!s[0].equals("pbkdf2-sha256"))return false;int rounds=Integer.parseInt(s[1]);if(rounds<100000||rounds>1000000)return false;return MessageDigest.isEqual(encode(password,s[2],rounds).getBytes(java.nio.charset.StandardCharsets.UTF_8),stored.getBytes(java.nio.charset.StandardCharsets.UTF_8));}catch(Exception e){return false;}}
}
