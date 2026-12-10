import json,sys
t=open('src/index.template.html').read(); css=open('src/app.css').read(); app=open('src/app.js').read()
def htmark():
    import os,base64
    f='assets/ht-mark.png'
    return '<img class="hthdr" alt="Harington" src="data:image/png;base64,%s">'%base64.b64encode(open(f,'rb').read()).decode() if os.path.exists(f) else ''
def hlogo():
    import os,base64
    for f,m in (('assets/harington.svg','image/svg+xml'),('assets/harington.png','image/png')):
        if os.path.exists(f): return '<img alt="Harington" src="data:%s;base64,%s">'%(m,base64.b64encode(open(f,'rb').read()).decode())
    return '<span class="hword">HARINGTON</span>'
def build(mode, cfg, out, head=''):
    be=open(f'src/backend-{mode}.js').read()
    s=t.replace('/*CSS*/',css).replace('/*CONFIG*/','window.APP_CONFIG='+json.dumps(cfg,ensure_ascii=False)+';').replace('/*BACKEND*/',be).replace('/*APP*/',app).replace('<!--HEAD_SCRIPTS-->',head).replace('__HARINGTON__',hlogo()).replace('__HTMARK__',htmark())
    open(out,'w').write(s); print(out,len(s))
build('demo',{'mode':'demo'},'dist/demo.html')
cfg=json.load(open('site.config.json')) if __import__('os').path.exists('site.config.json') else {'url':'https://PROJET.supabase.co','anonKey':'CLE_PUBLIQUE'}
cfg['mode']='supabase'
build('supabase',cfg,'dist/site/index.html','<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>')
