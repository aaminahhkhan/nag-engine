package expo.modules.folderevidence;
import java.util.Arrays;
import java.util.Base64;
import java.nio.charset.StandardCharsets;
import javax.crypto.spec.SecretKeySpec;
public final class FolderPeerProtocolTest {
 static void eq(Object a,Object b){if(!a.equals(b))throw new AssertionError("Wire mismatch");}
 interface Attempt{void run() throws Exception;}
 static void rejects(Attempt a)throws Exception{try{a.run();}catch(Exception expected){return;}throw new AssertionError("Accepted invalid binding");}
 public static void main(String[] args)throws Exception{
  String owner="10000000-0000-4000-8000-000000000001";
  String code="1111111111111111111111111111111111111111111111111111111111111111";
  String pair="33b6704d-353d-4afc-bacc-c4f4fab41712";
  String proof="95ebec4367357fd36321c6d4fdc8cea18d88b11950990869c84694e2dfdc9733";
  String scope="20000000-0000-4000-8000-000000000002";
  String msg="30000000-0000-4000-8000-000000000003";
  String device="40000000-0000-4000-8000-000000000004";
  String plain="{\"names\":[\"report.txt\",\"\u0622\u067e.txt\"]}";
  String sealed="BwcHBwcHBwcHBwcHEZ+riEvXqznbRLQ08ujU0muH5wNIGnPkMYFK9qKnd2Dt182e0k6ZHvnAiaZOCQOUePnV";
  String deviceProof="f0cb1df2943bcb592ed24cce73e7e6fd9d84a31d56f9fa5e62b9f7e7178024e8";
  byte[] data=Base64.getDecoder().decode(sealed),deviceKey=new byte[32];Arrays.fill(deviceKey,(byte)4);
  try(FolderPeerProtocol.Invitation invitation=FolderPeerProtocol.derive(owner,code)){
   eq(pair,invitation.pairId);eq(proof,invitation.joinProof);
   eq(deviceProof,FolderPeerProtocol.deviceProof(new SecretKeySpec(deviceKey,"HmacSHA256"),owner,pair,device));
   eq(plain,new String(FolderPeerProtocol.open(invitation.aesKeyForImport(),owner,pair,scope,msg,5,data),StandardCharsets.UTF_8));
   rejects(()->FolderPeerProtocol.open(invitation.aesKeyForImport(),owner,pair,scope,msg,6,data));
   rejects(()->FolderPeerProtocol.open(invitation.aesKeyForImport(),device,pair,scope,msg,5,data));
   rejects(()->FolderPeerProtocol.open(invitation.aesKeyForImport(),owner,pair,device,msg,5,data));
   rejects(()->FolderPeerProtocol.open(invitation.aesKeyForImport(),owner,pair,scope,device,5,data));
   data[data.length-1]^=1;
   rejects(()->FolderPeerProtocol.open(invitation.aesKeyForImport(),owner,pair,scope,msg,5,data));
   rejects(()->FolderPeerProtocol.open(invitation.aesKeyForImport(),owner,pair,scope,msg,5,new byte[28]));
  }
  rejects(()->FolderPeerProtocol.derive(owner,"invalid"));
  System.out.println("Independent Node→JCA invitation, proof, decryption and binding: PASS (11 checks)");
 }
}
