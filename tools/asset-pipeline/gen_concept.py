import shutil, sys
from gradio_client import Client
out = sys.argv[1]
P = ("cute chunky designer vinyl toy character, Halloween robot, oversized round carved jack-o-lantern pumpkin head "
     "with big glossy black eyes with white highlights and a warm glowing candle-lit carved smile, rosy cheeks, "
     "small round matte purple robot body with a glowing toxic green chest core and tiny rivets, stubby rounded arms and legs, "
     "tiny crooked witch hat, holding a small candy bucket, soft matte clay material, smooth surfaces, "
     "soft studio lighting, full body, three-quarter front view, centered, plain light grey background, 3D render, no text")
c = Client('black-forest-labs/FLUX.1-schnell', verbose=False)
for seed in (7, 21, 88):
    r = c.predict(P, seed, False, 1024, 1024, 4, api_name='/infer')
    img = r[0] if isinstance(r, (list, tuple)) else r
    shutil.copy(img, f'{out}/pumpkin_{seed}.webp' if str(img).endswith('webp') else f'{out}/pumpkin_{seed}.png')
    print('ok', seed, img, flush=True)
