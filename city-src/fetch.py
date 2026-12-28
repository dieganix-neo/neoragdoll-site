"""Downloads the map pieces build.py needs (Overture Maps, December 2026) into the CITY_CACHE folder. Usage: python3 fetch.py"""
import os, time
import pyarrow as pa, pyarrow.fs as fs, pyarrow.compute as pc, pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor
CACHE = os.environ.get('CITY_CACHE', '/tmp/city'); os.makedirs(CACHE, exist_ok=True)
# Behind a proxy with its own certificate, set HTTPS_PROXY and CITY_CA to the certificate file
s = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': os.environ['HTTPS_PROXY'], 'tls_ca_file_path': os.environ['CITY_CA']} if os.environ.get('CITY_CA') else {}))
W, S, E, N = -0.045, 51.516, 0.036, 51.557      # Mile End to Forest Gate, in degrees
def one(p):
  for a in range(4):
    try:
      with s.open_input_file(p) as h:
        f=pq.ParquetFile(h); m=f.metadata; names=[m.schema.column(i).path for i in range(m.num_columns)]
        ix={k:names.index('bbox.'+k) for k in('xmin','xmax','ymin','ymax')}
        rg=[]
        for i in range(m.num_row_groups):
          r=m.row_group(i); st=lambda k:r.column(ix[k]).statistics
          if st('xmin').min<=E and st('xmax').max>=W and st('ymin').min<=N and st('ymax').max>=S: rg.append(i)
        if not rg:return None
        t=f.read_row_groups(rg); b=t['bbox'].combine_chunks()
        g=lambda k:pc.struct_field(b,k)
        t=t.filter(pc.and_(pc.and_(pc.less_equal(g('xmin'),E),pc.greater_equal(g('xmax'),W)),pc.and_(pc.less_equal(g('ymin'),N),pc.greater_equal(g('ymax'),S))))
        return t if len(t) else None
    except OSError as e: err=e; time.sleep(1)
  raise err
for th in ['transportation/type=segment','base/type=water','base/type=land_use','base/type=land','base/type=infrastructure','buildings/type=building_part','buildings/type=building','places/type=place']:
  t0=time.time()
  L=[i.path for i in s.get_file_info(fs.FileSelector('overturemaps-us-west-2/release/2026-12-16.0/theme='+th))]
  with ThreadPoolExecutor(24) as ex: R=[r for r in ex.map(one,L) if r]
  t=pa.concat_tables(R); pq.write_table(t, CACHE + '/' + th.split('=')[1] + '.parquet'); print(th,len(L),len(t),round(time.time()-t0),flush=True)
