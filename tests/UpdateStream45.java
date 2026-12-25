package io.joey.briarwick;
import java.io.*;
import java.math.BigInteger;

public final class UpdateStream45 {
    public static void main(String[] args) throws Exception {
        int size = Integer.parseInt(args[0]);
        BufferedInputStream in = new BufferedInputStream(System.in);
        if (!UpdateStream.header(in).contains(args[1])) throw new AssertionError();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] hash = UpdateStream.receive(in,out,size);
        if (!String.format("%064x", new BigInteger(1, hash)).equals(args[1]) || out.size()!=size)
            throw new AssertionError();
        for(long invalid : new long[]{size-1, size+1, UpdateStream.LIMIT+1, 0}){
            try{
                UpdateStream.receive(new ByteArrayInputStream(out.toByteArray()),new ByteArrayOutputStream(),invalid);
                throw new AssertionError();
            }catch(IOException expected){ /* truncated, extra and invalid sizes */ }
        }
    }
}
