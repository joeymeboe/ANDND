package io.joey.briarwick;

import android.app.Activity;
import android.webkit.WebView;
import android.content.Intent;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import javax.imageio.ImageIO;

public final class OvernightPortraitTrace {
    static void check(boolean b){if(!b)throw new AssertionError();}
    static byte[] image(int rgb) throws Exception {
        BufferedImage b=new BufferedImage(1536,1024,1);
        for(int y=0;y<1024;y++)for(int x=0;x<1536;x++)
            b.setRGB(x,y,x<256||x>=1280?0xff00:y<512?rgb:0xff);
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        ImageIO.write(b,"jpeg",out);return out.toByteArray();
    }
    static String op(int i){return String.format("%032x",i);}
    static void reply(WebView v,int op,String code)throws Exception{
        String s=v.callbacks.poll(3,java.util.concurrent.TimeUnit.SECONDS);
        check(("window.andndPortraitResult&&window.andndPortraitResult('"+op(op)+"','"+code+"')").equals(s));
    }
    public static void main(String[] args){
        try {test(args[0]);System.exit(0);} catch(Throwable e){e.printStackTrace();System.exit(1);}
    }
    static void test(String root)throws Exception{
        Activity host=new Activity();host.dir=new File(root);
        WebView page=new WebView();
        PortraitPicker p=new PortraitPicker(host,page,"bundled");
        Intent data=new Intent("");
        String hero="hero",ally="ally",one="p"+op(1),two="p"+op(2),digest="d".repeat(64);
        check(!p.pick(one,hero,op(1)));p.loaded("bundled");
        String w=p.begin("d2","");
        check(!p.pick("../",hero,op(1))&&!p.pick(w,"other",op(1)));
        check(p.pick(w,hero,op(1)));int stale=host.code;
        p.cancel(w,hero,op(1));check(p.pick(w,ally,op(2)));
        check(p.result(stale,-1,data)&&page.callbacks.isEmpty());
        check(p.result(host.code,0,null));reply(page,2,"cancel");
        check(p.read(w,hero).isEmpty()&&p.read(w,ally).isEmpty());
        host.cr.bytes=image(0xff0000);
        check(p.pick(w,hero,op(3))&&p.result(host.code,-1,data));reply(page,3,"preview");
        String a=p.preview(w,hero,op(3));
        check(!a.isEmpty()&&p.preview(w,ally,op(3)).isEmpty()&&p.preview(w,hero,op(4)).isEmpty());
        byte[] bytes=Base64.getDecoder().decode(a);
        BufferedImage b=ImageIO.read(new ByteArrayInputStream(bytes));
        check(b.getWidth()==256&&b.getHeight()==256&&PortraitRaster.thumbnail(bytes));
        check((b.getRGB(20,120)&255)>220&&((b.getRGB(225,120)>>16)&255)>220);
        check(!new String(bytes,"ISO-8859-1").matches("(?s).*(JFIF|Exif|ICC_PROFILE).*"));
        check(!p.accept(w,ally,op(3))&&p.accept(w,hero,op(3))&&!p.accept(w,hero,op(3)));
        host.cr.bytes=image(0xffff00);
        check(p.pick(w,ally,op(4))&&p.result(host.code,-1,data));reply(page,4,"preview");
        check(p.accept(w,ally,op(4)));
        String other=p.read(w,ally);
        check(!a.equals(other)&&p.save(w,"d2",digest)&&p.save(w,one,"")&&!p.save(w,one,""));
        p.discard(w);check(p.read(w,hero).isEmpty());
        check(p.read(p.begin("d2","a".repeat(64)),hero).isEmpty());
        String clone=p.begin("d2",digest);
        check(a.equals(p.read(clone,hero))&&p.remove(clone,hero,op(5))&&p.save(clone,two,""));
        check(p.read(two,hero).isEmpty()&&other.equals(p.read(two,ally))&&a.equals(p.read(one,hero)));
        host.cr.bytes=new byte[]{1,2,3};
        check(p.pick(one,hero,op(6))&&p.result(host.code,-1,data));reply(page,6,"invalid");
        check(a.equals(p.read(one,hero)));
        check(p.pick(one,hero,op(7)));data.uri.scheme="file";check(p.result(host.code,-1,data));reply(page,7,"invalid");
        check(a.equals(p.read(one,hero)));
        try {PortraitRaster.sample(16384,16384);throw new AssertionError();}catch(IOException expected){}
        try {PortraitRaster.read(new ByteArrayInputStream(new byte[PortraitRaster.MAX_BYTES+1]));throw new AssertionError();}catch(IOException expected){}
        int[] expected={1,2,4,3,1,3,4,2};
        for(int i=1;i<=8;i++)check(PortraitRaster.crop(new int[]{1,2,3,4},2,2,i)[0]==expected[i-1]);
        Path dir=host.dir.toPath().resolve("portraits-v1");
        Path part=Files.createDirectory(dir.resolve(one+".part"));
        // The failed open must not displace the prior pair.
        check(!p.remove(one,hero,op(8))&&a.equals(p.read(one,hero)));
        Files.deleteIfExists(part);
        check(p.remove(one,hero,op(9)));
        p.loaded(null);
        p=new PortraitPicker(host,page,"bundled");p.loaded("bundled");
        check(p.read(one,hero).isEmpty()&&other.equals(p.read(one,ally)));
        Files.delete(dir.resolve(two));check(p.read(two,ally).isEmpty());
        check(p.erase(one)&&p.erase("d2")&&!Files.exists(dir.resolve(one)));
        System.out.println("PASS SDK 35 and synthetic JVM callbacks, 256 square, 8 transforms, bounded input, stale and invalid denied, isolated draft and play seats, write failure retained, cold removal and deletion");
    }
}
