"""Python Playwright + Chromium, no external requests."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
import os
import json
import struct
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

http=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
Thread(target=http.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(http.server_port)+'/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    errors=[]
    for width in [320,375,820,1280]:
        page=b.new_page(viewport={'width':width,'height':800},has_touch=True)
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.set_default_timeout(4000)
        page.goto(url)
        canvas=page.locator('#preview')
        def picture():
            return canvas.evaluate("c=>c.toDataURL()")
        def count(n):
            assert page.inner_text('#total').startswith(str(n)+' 図形')
        count(114)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        img=picture()
        page.click('#play')
        page.wait_for_function("document.getElementById('time').valueAsNumber>0.1")
        page.click('#play')
        assert picture()!=img
        page.click('#reset')
        assert picture()==img
        with page.expect_download() as sheet:
            page.click('#sheet')
        assert sheet.value.suggested_filename=='pattern-16.png'
        assert struct.unpack('>II',sheet.value.path().read_bytes()[16:24])==(1600,1600)
        assert picture()==img
        page.select_option('#sample','市松と波紋')
        count(85)
        page.click('#undo')
        count(114)
        page.click('#redo')
        count(85)
        for name,n in [('万華鏡',55),('光のダイヤル',91),('白紙',0)]:
            page.select_option('#sample',name)
            count(n)
        page.click('#add')
        count(1)
        page.check('[data-key=fill]')
        canvas.scroll_into_view_if_needed()
        box=canvas.bounding_box()
        x,y=box['x']+box['width']/2,box['y']+box['height']/2
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+box['width']/8,y,steps=4)
        page.mouse.up()
        assert page.input_value('[data-key=x][type=number]')=='100'
        page.click('#undo')
        assert page.input_value('[data-key=x][type=number]')=='0'
        page.select_option('[data-key=shape]','polygon')
        page.select_option('[data-key=layout]','radial')
        page.fill('[data-key=count][type=number]','12')
        count(12)
        page.click('#copy')
        count(24)
        page.click('#back')
        page.uncheck('[data-key=visible]')
        count(12)
        page.click('#remove')
        count(12)
        page.fill('[data-key=spin][type=number]','2')
        page.locator('#time').press('ArrowRight')
        frame=picture()
        with page.expect_download() as d:
            page.click('#save')
        saved=d.value.path().read_bytes()
        data=json.loads(saved)
        assert data['time']==.01 and data['layers'][0]['count']==12
        page.select_option('#sample','白紙')
        count(0)
        for payload in [b'{',b'{"layers":[null]}',saved]:
            page.set_input_files('#file',{'name':'pattern.json','mimeType':'application/json','buffer':payload})
            if payload==saved:
                page.wait_for_function("document.getElementById('total').textContent.startsWith('12 ')")
            else:
                page.wait_for_selector('#status:text("読み込めません")')
                count(0)
        assert picture()==frame
        with page.expect_download() as png:
            page.click('#png')
        assert struct.unpack('>II',png.value.path().read_bytes()[16:24])==(1600,1600)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        page.close()
        print('OK',width,flush=True)
    b.close()
http.shutdown()
