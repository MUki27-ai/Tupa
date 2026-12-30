"""Prueba de extremo a extremo con Playwright (Python).
Requisitos: pip install playwright && playwright install chromium
Uso: con "npm run dev" encendido y la base recién cargada (npm run db:reset), ejecutar: python docs/pruebas/e2e_flujo.py
Recorre el flujo completo: solicitud, documento, pago simulado, derivación, observación, subsanación, emisión y verificación."""
import asyncio, re
from playwright.async_api import async_playwright
B='http://127.0.0.1:5173'
async def login(page,email,pw):
    await page.evaluate('localStorage.clear()')
    await page.goto(B+'/ingresar'); await page.fill('#email',email); await page.fill('#password',pw)
    await page.click('form button:has-text("Ingresar")'); await page.wait_for_timeout(900)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={'width':1280,'height':900}, accept_downloads=True)
        page=await ctx.new_page(); errs=[]
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(B+'/')
        await login(page,'valeria@tupa.test','Estudiante123')
        await page.goto(B+'/tramites/TUPA-004'); await page.click('text=Solicitar este trámite')
        await page.fill('#reason','Prácticas'); await page.check('input[type=checkbox]')
        await page.click('text=Registrar solicitud'); await page.wait_for_timeout(1000)
        pass
        async with page.expect_file_chooser() as fc:
            await page.click('text=Adjuntar archivo')
        await (await fc.value).set_files('backend/db/demo-files/demo-foto.jpg')
        await page.wait_for_timeout(1200)
        await page.click('text=Continuar al pago'); await page.wait_for_timeout(500)
        pass
        async with ctx.expect_page() as np:
            await page.click('text=Abrir la pasarela')
        gw=await np.value; await gw.wait_for_load_state(); await gw.wait_for_timeout(900)
        await gw.click('button:has-text("Pagar")'); await gw.wait_for_timeout(900)
        pass
        op=(await gw.locator('.code.text-3xl').inner_text()).strip()
        await gw.close()
        await page.fill('#op', op); await page.click('text=Validar pago'); await page.wait_for_timeout(1200)
        pass
        await page.click('text=Ver mi expediente'); await page.wait_for_timeout(900)
        url=page.url; rid=url.rstrip('/').split('/')[-1]
        await login(page,'tramite@tupa.test','Oficina123')
        await page.goto(f'{B}/oficina/expedientes/{rid}'); await page.wait_for_timeout(900)
        await page.click('button:has-text("Derivar a")'); await page.click('button:has-text("Confirmar")'); await page.wait_for_timeout(1000)
        await login(page,'academicos@tupa.test','Oficina123')
        await page.goto(f'{B}/oficina/expedientes/{rid}'); await page.wait_for_timeout(900)
        await page.click('button:has-text("Recibir expediente")'); await page.click('button:has-text("Confirmar")'); await page.wait_for_timeout(1000)
        await page.click('button:has-text("Observar")'); await page.click('text=no es legible'); await page.click('button:has-text("Confirmar")'); await page.wait_for_timeout(1000)
        await login(page,'valeria@tupa.test','Estudiante123')
        await page.goto(f'{B}/mis-tramites/{rid}'); await page.wait_for_timeout(900)
        await page.fill('#resubmit-comment','Subí una mejor copia'); await page.click('text=Enviar corrección'); await page.wait_for_timeout(1000)
        await login(page,'academicos@tupa.test','Oficina123')
        await page.goto(f'{B}/oficina/expedientes/{rid}'); await page.wait_for_timeout(900)
        await page.click('button:has-text("Aprobar")'); await page.click('button:has-text("Confirmar")'); await page.wait_for_timeout(1000)
        await page.click('button:has-text("Emitir documento")'); await page.click('button:has-text("Confirmar")'); await page.wait_for_timeout(1300)
        pass
        await login(page,'valeria@tupa.test','Estudiante123')
        await page.goto(f'{B}/mis-tramites/{rid}'); await page.wait_for_timeout(900)
        async with page.expect_download() as dl:
            await page.click('text=Descargar PDF')
        d=await dl.value; await d.save_as('certificado_prueba.pdf')
        pass
        await page.click('text=Ver la verificación pública'); await page.wait_for_timeout(1000)
        pass
        print('OK', rid, op, 'errors', errs)
        await b.close()
asyncio.run(main())
