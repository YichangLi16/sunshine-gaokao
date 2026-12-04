package cn.liaoning.gaokao.service;

import com.fasterxml.jackson.databind.*;
import cn.liaoning.gaokao.web.Api;
import org.springframework.stereotype.Service;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.awt.RenderingHints;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.Semaphore;

/** On-demand backup for slow external images. No arbitrary URL input, no bulk image download. */
@Service public class CampusImages {
 private static final Set<String> HOSTS=Set.of("static-data.gaokao.cn","jjc.xjhtc.edu.cn","www.sdmu.edu.cn","www.hi-hltu.edu.cn","news.uestc.edu.cn","rcxq.swu.edu.cn");
 private static final long LIMIT=32L*1024*1024;
 private final ObjectMapper json;private final Semaphore slots=new Semaphore(6);
 private final Path root=Path.of(System.getenv().getOrDefault("GK_FRONTEND","frontend/dist")),cache=Path.of(".local/campus-image-cache").toAbsolutePath();
 private volatile JsonNode index;
 public CampusImages(ObjectMapper json){this.json=json;}
 public static boolean allowed(URI uri){return "https".equals(uri.getScheme())&&HOSTS.contains(uri.getHost())&&uri.getRawUserInfo()==null&&(uri.getPort()==-1||uri.getPort()==443);}
 public byte[] get(String school)throws Exception{
  if(index==null)synchronized(this){if(index==null)index=json.readTree(root.resolve("campus-media.json").toFile());}
  var entry=index.get(school);if(entry==null)throw Api.fail(404,"CAMPUS_IMAGE_MISSING","没有匹配到该学校的校园照片");
  var sources=new LinkedHashSet<String>();sources.add(entry.path("src").asText());entry.path("fallbackSrcs").forEach(n->sources.add(n.asText()));
  sources.removeIf(s->{try{return !allowed(URI.create(s));}catch(Exception e){return true;}});
  if(sources.isEmpty())throw Api.fail(404,"CAMPUS_IMAGE_MISSING","该学校没有远程备用照片");
  String key=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(String.join("|",sources).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
  var file=cache.resolve(key+".jpg");if(Files.isRegularFile(file))return Files.readAllBytes(file);
  if(!slots.tryAcquire())throw Api.fail(503,"IMAGE_BUSY","照片正在加载，请稍后重试");
  try{
   for(String source:sources){try{byte[] image=thumbnail(download(URI.create(source)));put(file,image);return image;}catch(IOException|IllegalArgumentException e){/* Try another photograph of this school. */}}
   throw Api.fail(502,"IMAGE_UNAVAILABLE","校园照片暂时无法加载，可稍后重试");
  }finally{slots.release();}
 }
 private byte[] download(URI uri)throws IOException{
  for(int redirects=0;redirects<3;redirects++){
   if(!allowed(uri))throw new IOException("Unapproved image host");
   var c=(HttpURLConnection)uri.toURL().openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(3000);c.setReadTimeout(3000);c.setRequestProperty("User-Agent","Mozilla/5.0");c.setRequestProperty("Accept","image/jpeg,image/png,image/*;q=0.8");
   try{int status=c.getResponseCode();if(status>=300&&status<400){String location=c.getHeaderField("Location");if(location==null)throw new IOException("Missing redirect");uri=uri.resolve(location);continue;}
    if(status!=200||!String.valueOf(c.getContentType()).startsWith("image/")||c.getContentLengthLong()>2*1024*1024)throw new IOException("Invalid image response");
    try(var in=c.getInputStream()){byte[] bytes=in.readNBytes(2*1024*1024+1);if(bytes.length>2*1024*1024)throw new IOException("Image too large");return bytes;}
   }finally{c.disconnect();}
  }throw new IOException("Too many redirects");
 }
 public static byte[] thumbnail(byte[] bytes)throws IOException{
  try(var input=ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))){var readers=ImageIO.getImageReaders(input);if(!readers.hasNext())throw new IOException("Unsupported image");var reader=readers.next();
   try{reader.setInput(input);int w=reader.getWidth(0),h=reader.getHeight(0);if(w<1||h<1||(long)w*h>20_000_000)throw new IOException("Invalid image dimensions");
    var original=reader.read(0);double scale=Math.min(1,800d/w);var small=new BufferedImage(Math.max(1,(int)(w*scale)),Math.max(1,(int)(h*scale)),BufferedImage.TYPE_INT_RGB);
    var g=small.createGraphics();try{g.setColor(java.awt.Color.WHITE);g.fillRect(0,0,small.getWidth(),small.getHeight());g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BILINEAR);g.drawImage(original,0,0,small.getWidth(),small.getHeight(),null);}finally{g.dispose();}
    var out=new ByteArrayOutputStream();ImageIO.write(small,"jpg",out);return out.toByteArray();
   }finally{reader.dispose();}
  }
 }
 private synchronized void put(Path file,byte[] bytes)throws IOException{
  Files.createDirectories(cache);Files.write(file,bytes);
  try(var stream=Files.list(cache)){var files=stream.filter(p->p.getFileName().toString().matches("[a-f0-9]{64}\\.jpg")).sorted(Comparator.comparingLong(p->p.toFile().lastModified())).toList();long total=0;for(var p:files)total+=Files.size(p);for(var p:files){if(total<=LIMIT)break;long size=Files.size(p);if(Files.deleteIfExists(p))total-=size;}}
 }
}
