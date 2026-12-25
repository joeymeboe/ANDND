"""Source audit controls. All data below is synthetic and local."""
from dataclasses import replace
from pathlib import Path
import sys
import subprocess
import textwrap
import unittest
import tempfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.source_geometry import Frame
from campaign.source_review import links, index, read_json, table


class Preparation(unittest.TestCase):
    def setUp(self):
        self.frame=Frame('u',(320,180),(16,48,80,112,144,176),(20,52,84,116),'left',5,2)

    def test_measurement(self):
        f=self.frame
        self.assertEqual(f.verify(((128,20),(64,10)),(5,3),'u')['residual'],0)
        self.assertEqual(f.crop(1,0,4,3),dict(x=[3,96,15],y=[3,96,15],tolerance=2))
        self.assertEqual(f.grid(*f.pixel(4.5,2.5)),(4.5,2.5))

    def test_bad_frame(self):
        for mutate in [{'feet':None},{'rows':(20,56,92,128)},{'rows':(20,52,84,116,148)},
                       {'cols':(16,52,80,112,144,176)},{'level':'v'},{'north':'unknown'}]:
            with self.subTest(mutate=mutate), self.assertRaises(ValueError):
                replace(self.frame,**mutate).verify(((128,20),(64,10)),(5,3),'u')
        for bad in ([],[(128,20)],[(128,20),(72,10)]):
            with self.assertRaises(ValueError):
                self.frame.verify(bad,(5,3),'u')
        with self.assertRaises(ValueError):
            self.frame.crop(1,0,7,3)

    def test_links(self):
        records={k:dict(kind='place',basis='explicit',evidence=['s'],refs=refs)
                 for k,refs in [('north',['south']),('south',[])]}
        rows=[dict(id=k,kind='place',basis='explicit',units='s',refers_to=out,used_by=into)
              for k,out,into in [('north','south',''),('south','','north')]]
        self.assertEqual(links(records,rows)['south'],['north'])
        with self.assertRaises(ValueError):
            index(rows+rows,'id')
        for changes in ({'used_by':''},{'kind':'route'},{'units':'t'},{'refers_to':'missing'}):
            with self.assertRaises(ValueError):
                links(records,[rows[0],dict(rows[1],**changes)])

    def test_mistaken_speaker(self):
        # Invented case. Neither a speaker's testimony nor a report to
        # another traveler can overwrite an independent observation.
        control = """
            const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
            const {A,P}=vm.runInNewContext(['area','area-play'].map(n=>
              fs.readFileSync('game/'+n+'.js','utf8')).join('\\n;')+
              '\\n;({A:Area,P:AreaPlay})',{TextEncoder});
            const doc={format:1,revision:1,rules:'5e-2014',campaign:'control',area:'rain',
              title:'Weather post',clock:null,entry:'shelter',
              places:[{id:'shelter',name:'Shelter',text:'There is a marker outside.'}],
              people:[{id:'scout',name:'Sam',text:'I thought the rain had stopped.',at:'shelter'}],
              facts:[{id:'belief',text:'Sam believes the ground is dry.',knows:['scout']},
                     {id:'observation',text:'The ground is wet.',knows:[]}],
              events:[{id:'hear',on:'talk',person:'scout',fact:'belief'},
                      {id:'see',on:'inspect',at:'shelter',label:'Look outside',fact:'observation'}],
              items:[],routes:[]};
            const a=A.read(A.pack(doc)),before=A.canonical(a);
            let s=P.create(a,{play:'control',seed:31});
            const send=x=>s=P.step(a,s,P.request(a,s,x));
            send({verb:'talk',id:'scout'});send({verb:'inspect',id:'see'});
            assert.equal(P.view(a,s).facts.length,2);
            send({verb:'switch'});assert.equal(P.view(a,s).facts.length,0);
            assert.equal(P.view(a,s).journal.length,0);
            send({verb:'switch'});send({verb:'report',fact:'belief'});
            send({verb:'switch'});assert.equal(P.view(a,s).facts.length,1);
            assert(!P.view(a,s).facts[0].includes('wet'));
            assert.equal(P.speaker(a,s,'scout').knowledge.length,1);
            assert.equal(A.canonical(a),before);
        """
        subprocess.run(['node','-e',textwrap.dedent(control)],check=True,cwd=Path(__file__).resolve().parents[1])

    def test_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            f=Path(tmp)/'fixture'
            f.write_text('{"a":1,"a":2}',encoding='utf-8')
            with self.assertRaises(ValueError):
                read_json(f)
            f.write_text("id\tname\n1\twillow\t2\n",encoding='utf-8')
            with self.assertRaises(ValueError):
                table(f)


if __name__=='__main__':
    unittest.main()
