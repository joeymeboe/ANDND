// Parse a single in-memory unit at a time. Never resolve class paths, process annotations or emit bytecode.
import java.io.*;
import java.net.URI;
import java.util.*;
import javax.tools.*;
import com.sun.source.tree.*;
import com.sun.source.util.*;
public class JavaScan {
 public static void main(String[] args) throws Exception {
  var input=new BufferedReader(new InputStreamReader(System.in));
  var compiler=ToolProvider.getSystemJavaCompiler();
  for(String row;(row=input.readLine())!=null;){
   String id=row.split(" ",2)[0],text=new String(Base64.getDecoder().decode(row.split(" ",2)[1]),java.nio.charset.StandardCharsets.UTF_8);
   var source=new SimpleJavaFileObject(URI.create("string:///Audit.java"),JavaFileObject.Kind.SOURCE){
    public CharSequence getCharContent(boolean ignore){return text;}
   };
   var diagnostics=new DiagnosticCollector<JavaFileObject>();
   var task=(JavacTask)compiler.getTask(null,null,diagnostics,List.of("-proc:none"),null,List.of(source));
   for(var tree:task.parse()){
    var pos=Trees.instance(task).getSourcePositions();
    new TreeScanner<Void,Long>(){
     public Void scan(Tree t,Long owner){
      if(t==null)return null;
      long start=pos.getStartPosition(tree,t),end=pos.getEndPosition(tree,t);
      if(start>=0&&end>=start){
       String name=t instanceof MethodTree m?m.getName().toString():t instanceof ClassTree c?c.getSimpleName().toString():
        t instanceof VariableTree v?v.getName().toString():t instanceof MethodInvocationTree a?a.getMethodSelect().toString():"";
       if(!name.matches("[A-Za-z0-9_.$<>]+"))name="";
       System.out.println(id+"\t"+owner+"\t"+t.getKind()+"\t"+start+"\t"+end+"\t"+tree.getLineMap().getLineNumber(start)+"\t"+name);
       if(t instanceof MethodTree||t instanceof LambdaExpressionTree||t instanceof ClassTree)owner=start;
      }
      return super.scan(t,owner);
     }
    }.scan(tree,-1L);
   }
   if(diagnostics.getDiagnostics().stream().anyMatch(d->d.getKind()==Diagnostic.Kind.ERROR))throw new IOException("parser failure "+id);
  }
 }
}
