package io.joey.briarwick;

import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.*;
import android.util.Base64;
import java.net.Socket;
import javax.net.ssl.SSLSocket;
import org.json.JSONObject;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;

/** A single private, immutable APK. All I/O runs on one worker, never on WebView's thread. */
final class UpdateStore {
    static final ExecutorService worker = Executors.newSingleThreadExecutor();
    static final String TYPE = "application/vnd.android.package-archive";
    private static final String[] COLS = {Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME,
        Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED, Document.COLUMN_FLAGS};
    final Context app;
    final SharedPreferences prefs;
    final ContentResolver resolver;
    private final PackageInfo installed;
    private final Set<String> skipped = new HashSet<>();

    @SuppressWarnings("deprecation")
    UpdateStore(Context c) {
        app=c.getApplicationContext();
        prefs=app.getSharedPreferences("updates",0);
        resolver=app.getContentResolver();
        try { installed=app.getPackageManager().getPackageInfo(app.getPackageName(),flags()); }
        catch(PackageManager.NameNotFoundException e){throw new IllegalStateException(e);}
    }

    @SuppressWarnings("deprecation")
    private static int flags(){
        return Build.VERSION.SDK_INT>=28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }
    @SuppressWarnings("deprecation")
    private static Signature[] signers(PackageInfo info){
        return Build.VERSION.SDK_INT>=28 ? info.signingInfo.getApkContentsSigners() : info.signatures;
    }
    @SuppressWarnings("deprecation")
    private static long code(PackageInfo info){
        return Build.VERSION.SDK_INT>=28 ? info.getLongVersionCode() : info.versionCode;
    }
    // The preference record publishes both the label and the matching file.
    // Old installations have no slot flag and continue using ready.apk.
    private static File slot(Context c,boolean alternate){
        return new File(c.getNoBackupFilesDir(),alternate?"ready-other.apk":"ready.apk");
    }
    static File readyFile(Context c){
        return slot(c,c.getSharedPreferences("updates",0).getBoolean("alternate",false));
    }
    String pending(){
        return prefs.getLong("code",0)>code(installed) && readyFile(app).isFile() ? prefs.getString("version",null) : null;
    }
    private String digest(InputStream source, FileOutputStream out) throws Exception {
        if(source==null)throw new IOException();
        try (InputStream in=source) {
            MessageDigest hash=MessageDigest.getInstance("SHA-256");
            byte[] buf=new byte[128*1024];
            for(int n;(n=in.read(buf))!=-1;){
                if(out!=null)out.write(buf,0,n);
                hash.update(buf,0,n);
            }
            return android.util.Base64.encodeToString(hash.digest(),android.util.Base64.NO_WRAP);
        }
    }
    // A replacement, never returning from the installer, is the success signal.
    // Recheck the installed bytes and the exact source before deleting any document.
    void cleanup(){
        long target=prefs.getLong("code",0);
        // Runs on the same worker as scan. A kill can leave a read-only
        // part or an unreferenced slot on either side of the metadata write.
        new File(app.getNoBackupFilesDir(),"checking.apk").delete();
        File ready=readyFile(app);
        slot(app,!prefs.getBoolean("alternate",false)).delete();
        if(target==0){ ready.delete();return; }
        if(target>code(installed))return;
        try{
            String hash=prefs.getString("digest","");
            if(ready.exists()&&!ready.delete())return;
            if(prefs.contains("source") && target==code(installed) && hash.equals(digest(new FileInputStream(app.getApplicationInfo().sourceDir),null))){
                Uri uri=Uri.parse(prefs.getString("source",""));
                try(Cursor cur=resolver.query(uri,COLS,null,null,null)){
                    if(cur==null)return;
                    if(cur.moveToFirst() && prefs.getString("name","").equals(cur.getString(1))
                            && (cur.getInt(4)&Document.FLAG_SUPPORTS_DELETE)!=0
                            && hash.equals(digest(resolver.openInputStream(uri),null))){
                        if(!DocumentsContract.deleteDocument(resolver,uri))return;
                    }
                }
            }
            prefs.edit().remove("alternate").remove("code").remove("digest").remove("source").remove("name").remove("version").commit();
        }catch(Exception ignored){ /* Access can be temporarily unavailable. Retry on the next launch. */ }
    }

    // A manual installation may bypass staging. Same-code copies, including a
    // single user-picked APK, must match the installed APK byte for byte.
    private boolean cleanCurrent(Candidate f) throws Exception {
        if(!f.canRemove || !InstallerPolicy.label(f.name).equals(installed.versionName))return false;
        File current=new File(app.getApplicationInfo().sourceDir);
        return f.size==current.length() && digest(new FileInputStream(current),null)
                .equals(digest(resolver.openInputStream(f.uri),null))
                && DocumentsContract.deleteDocument(resolver,f.uri);
    }
    // Check again immediately before deletion. A transfer may have replaced
    // an earlier version under the same URI while we inspected the private copy.
    private boolean cleanOlder(Candidate f,String hash) throws Exception {
        try(Cursor cur=resolver.query(f.uri,COLS,null,null,null)){
            if(cur==null || !cur.moveToFirst() || !f.name.equals(cur.getString(1))
                    || f.size!=cur.getLong(2) || f.modified!=cur.getLong(3)
                    || (cur.getInt(4)&Document.FLAG_SUPPORTS_DELETE)==0)return false;
        }
        return hash.equals(digest(resolver.openInputStream(f.uri),null))
                && DocumentsContract.deleteDocument(resolver,f.uri);
    }
    private static final class Candidate {
        final Uri uri;
        final boolean canRemove;
        final String name;
        final long size,modified;
        Candidate(Uri u,Cursor row){canRemove=(row.getInt(4)&Document.FLAG_SUPPORTS_DELETE)!=0;uri=u;name=row.getString(1);size=row.isNull(2)?-1:row.getLong(2);modified=row.getLong(3);}
    }

    enum Result { READY, OFFLINE, DENIED, DAMAGED, EMPTY, CURRENT, CLEANED, ACCESS, UNREADABLE, INVALID }

    String version(){return installed.versionName;}
    void resetCache(){skipped.clear();}

    // A grant for Documents can also see our own named inbox. Do not search other
    // subdirectories or expand permission to prune older files with a parent grant.
    private boolean collect(Uri root, String parent, List<Candidate> files) throws IOException {
        Uri query=parent==null?root:DocumentsContract.buildChildDocumentsUriUsingTree(root,parent);
        boolean child=false;
        try(Cursor cursor=resolver.query(query,COLS,null,null,null)){
            if(cursor==null)throw new IOException();
            while(cursor.moveToNext()){
                String id=cursor.getString(0);
                if(InstallerPolicy.documentsParent(root.getAuthority(),parent)
                        && InstallerPolicy.dedicatedInbox(root.getAuthority(),id)){
                    child=true;
                    continue;
                }
                if(InstallerPolicy.label(cursor.getString(1))==null)continue;
                Uri file=parent==null?root:DocumentsContract.buildDocumentUriUsingTree(root,id);
                files.add(new Candidate(file,cursor));
            }
        }
        return child;
    }

    Result scan(Uri single,boolean manual){
        String path=prefs.getString("tree",null);
        if(path==null&&single==null)return Result.ACCESS;
        if(manual)skipped.clear();
        try{
            Uri root=single!=null?single:Uri.parse(path);
            String parent=single!=null?null:DocumentsContract.getTreeDocumentId(root);
            boolean inbox=InstallerPolicy.dedicatedInbox(root.getAuthority(),parent);
            List<Candidate> files=new ArrayList<>();
            boolean unreadable=false;
            if(collect(root,parent,files)){
                try{collect(root,"primary:Documents/ANDND",files);}
                catch(Exception unavailable){unreadable=true;}
            }
            files.sort((a,b)->Long.compare(b.modified,a.modified));
            boolean cleaned=false,staged=false,invalid=false;
            for(Candidate f:files){
                String key=f.uri+"|"+f.size+"|"+f.modified;
                if(skipped.contains(key))continue;
                try{
                    if(f.size==0){unreadable=true;continue;}
                    if(cleanCurrent(f)){cleaned=true;continue;}
                    switch(inspect(f,inbox)){
                        case REMOVE_OLD:cleaned=true;break;
                        case STAGE:staged=true;skipped.add(key);break;
                        // Android may report the final size and time while the sender is
                        // still writing. Never cache a failed read as a final result.
                        case RETRY:unreadable=true;break;
                        case REJECT:invalid=true;skipped.add(key);break;
                        default:skipped.add(key);
                    }
                }catch(Exception ignored){
                    unreadable=true;
                }
            }
            if(staged)return Result.READY;
            if(unreadable)return Result.UNREADABLE;
            if(invalid || (single!=null && files.isEmpty()))return Result.INVALID;
            if(cleaned)return Result.CLEANED;
            return files.isEmpty()?Result.EMPTY:Result.CURRENT;
        }catch(Exception e){return single==null?Result.ACCESS:Result.UNREADABLE;}
    }

    @SuppressWarnings("deprecation")
    private InstallerPolicy.Decision inspect(Candidate f,boolean inbox) throws Exception{
        File part=new File(app.getNoBackupFilesDir(),"checking.apk");
        try{
            // A previous attempt could stop after making this file read-only.
            if(part.exists()&&!part.delete())throw new IOException();
            String hash;
            try(FileOutputStream out=new FileOutputStream(part)){
                hash=digest(resolver.openInputStream(f.uri),out);
                out.getFD().sync();
            }
            if(part.length()==0 || (f.size>=0 && f.size!=part.length()))return InstallerPolicy.Decision.RETRY;
            return verifyAndStage(part,hash,f.name,0,f,inbox);
        }finally{if(part.exists())part.delete();}
    }

    // File imports and ZeroTier downloads use identical Android identity,
    // signer, upgrade and two-slot commit checks. Downloads have no source URI.
    private InstallerPolicy.Decision verifyAndStage(File part,String hash,String name,
            long expectedCode,Candidate f,boolean inbox) throws Exception {
        PackageInfo candidate=app.getPackageManager().getPackageArchiveInfo(part.getAbsolutePath(),flags());
        if(candidate==null)return InstallerPolicy.Decision.RETRY;
        if(expectedCode!=0 && code(candidate)!=expectedCode)return InstallerPolicy.Decision.REJECT;
        boolean sameApp=installed.packageName.equals(candidate.packageName)
                && signers(installed).length>0 && Arrays.equals(signers(installed),signers(candidate));
        if(!sameApp || !InstallerPolicy.label(name).equals(candidate.versionName))
            return InstallerPolicy.Decision.REJECT;
        InstallerPolicy.Decision decision=InstallerPolicy.decide(name,candidate.versionName,
                code(candidate),code(installed),pending()==null?0:prefs.getLong("code",0),
                sameApp,f!=null && inbox && f.canRemove);
        if(decision==InstallerPolicy.Decision.REMOVE_OLD)
            return cleanOlder(f,hash)?decision:InstallerPolicy.Decision.KEEP;
        if(decision!=InstallerPolicy.Decision.STAGE)return decision;
        // Never overwrite the bytes belonging to the last durable receipt.
        // Both destinations are on the same private volume as the part.
        boolean oldFlag=prefs.getBoolean("alternate",false);
        File previous=slot(app,oldFlag);
        boolean newFlag=previous.isFile()?!oldFlag:false;
        File next=slot(app,newFlag);
        long oldCode=prefs.getLong("code",0);
        String oldVersion=prefs.getString("version",null),oldHash=prefs.getString("digest",null);
        String oldSource=prefs.getString("source",null),oldName=prefs.getString("name",null);
        if(!part.setReadOnly()||!part.renameTo(next))throw new IOException();
        boolean published=false;
        try{
            published=prefs.edit().putBoolean("alternate",newFlag).putLong("code",code(candidate))
                .putString("version",candidate.versionName).putString("digest",hash)
                .putString("source",f==null?null:f.uri.toString()).putString("name",name).commit();
            if(!published)throw new IOException();
        }finally{
            if(!published){
                // commit can change the in-memory map even when disk I/O fails.
                // Restore just the staging keys. If durability is uncertain keep
                // both files until the next startup reads the durable pointer.
                SharedPreferences.Editor prior=prefs.edit();
                if(oldCode==0){
                    prior.remove("alternate").remove("code").remove("version")
                        .remove("digest").remove("source").remove("name");
                }else{
                    prior.putBoolean("alternate",oldFlag).putLong("code",oldCode)
                        .putString("version",oldVersion).putString("digest",oldHash)
                        .putString("source",oldSource).putString("name",oldName);
                }
                if(prior.commit())next.delete();
            }
        }
        if(!previous.equals(next))previous.delete();
        return decision;
    }

    private String installedHash;

    private JSONObject updateRequest(boolean receipt) throws Exception {
        if(installedHash==null){
            String digest=digest(new FileInputStream(app.getApplicationInfo().sourceDir),null);
            installedHash=ZeroLink.hex(Base64.decode(digest,Base64.DEFAULT));
        }
        JSONObject req=new JSONObject().put("op",receipt?"update-receipt":"update")
            .put("installed",code(installed)).put("installedHash",installedHash);
        if(pending()!=null){
            req.put("staged",prefs.getLong("code",0));
            req.put("stagedHash",ZeroLink.hex(Base64.decode(prefs.getString("digest",""),Base64.DEFAULT)));
        }
        return req;
    }

    Result checkZero(){
        Result result;
        try{result=transfer(false);}
        catch(Exception e){return Result.OFFLINE;}
        if(result==Result.READY){
            // An interrupted receipt is also reported on the next regular check.
            try{transfer(true);}catch(Exception ignored){}
        }
        return result;
    }

    private Result transfer(boolean receipt) throws Exception {
        String id=UUID.randomUUID().toString().replace("-","");
        try(Socket raw=new Socket();
            SSLSocket tls=ZeroLink.connect(app,raw,id,updateRequest(receipt))){
            tls.setSoTimeout(15000);
            BufferedInputStream input=new BufferedInputStream(tls.getInputStream());
            JSONObject meta=new JSONObject(UpdateStream.header(input));
            if(!id.equals(meta.getString("id")))return Result.DAMAGED;
            switch(meta.getString("status")){
                case "denied":return Result.DENIED;
                case "current":return Result.CURRENT;
                case "apk":break;
                default:return Result.DAMAGED;
            }
            if(receipt)return Result.DAMAGED;
            long target=meta.getLong("code"),bytes=meta.getLong("bytes");
            String version=meta.getString("version"),expected=meta.getString("sha256");
            String name="ANDND-"+version+".apk";
            if(!version.equals(InstallerPolicy.label(name))||!expected.matches("[a-f0-9]{64}")
               ||bytes<1||bytes>UpdateStream.LIMIT||target<=code(installed)
               ||(pending()!=null&&target<=prefs.getLong("code",0)))return Result.DAMAGED;
            File part=new File(app.getNoBackupFilesDir(),"checking.apk");
            try{
                if(part.exists()&&!part.delete())return Result.UNREADABLE;
                byte[] actual;
                try(FileOutputStream out=new FileOutputStream(part)){
                    actual=UpdateStream.receive(input,out,bytes);
                    out.getFD().sync();
                }
                if(part.length()!=bytes||!expected.equals(ZeroLink.hex(actual)))return Result.DAMAGED;
                InstallerPolicy.Decision verdict=verifyAndStage(part,
                    Base64.encodeToString(actual,Base64.NO_WRAP),name,target,null,false);
                return verdict==InstallerPolicy.Decision.STAGE?Result.READY:Result.DAMAGED;
            }catch(Exception invalid){return Result.DAMAGED;}
            finally{if(part.exists())part.delete();}
        }
    }
}
