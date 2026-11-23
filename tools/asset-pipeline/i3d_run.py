import shutil, sys, time
from gradio_client import Client, handle_file
SP = sys.argv[1]
c = Client('microsoft/TRELLIS.2', verbose=False)
t = time.time()
c.predict(api_name='/start_session')
pre = c.predict(handle_file(f'{SP}/i3d/hero.png'), api_name='/preprocess_image')
shutil.copy(pre['path'] if isinstance(pre, dict) else pre, f'{SP}/i3d/hero_pre.png')
print('pre', time.time() - t, flush=True)
c.predict(handle_file(f'{SP}/i3d/hero_pre.png'), 42, '1536', api_name='/image_to_3d')
print('gen', time.time() - t, flush=True)
glb, dl = c.predict(500000, 4096, api_name='/extract_glb')
shutil.copy(glb, f'{SP}/i3d/trellis_hero.glb')
print('done', time.time() - t, flush=True)
