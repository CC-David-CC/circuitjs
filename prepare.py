#!/usr/bin/env python3
"""Build pinned CircuitJS source into ignored app-local assets for the app builder."""
import argparse, hashlib, json, pathlib, shutil, subprocess, tarfile, tempfile, urllib.request, zipfile

HERE = pathlib.Path(__file__).resolve().parent
REV = '8ac55f22a03606579b822b3dccd4dc10de1ddc5b'
SHA = '9090e3553566e11be1fce0f53139987d76a43cd0526ac005ff06ff80295e6a72'
URL = f'https://codeload.github.com/pfalstad/circuitjs1/tar.gz/{REV}'
ORIGINAL = '''        if (item == "exportaslocalfile") {
            this.doExportAsLocalFile();
            this.app.unsavedChanges = false;
        }'''
REPLACEMENT = '''        if (item == "exportaslocalfile") {
            window.parent.postMessage({codiCircuitSave: true}, window.location.origin);
        }'''

def workspace_about(source):
    """Keep the authors, notices and complete source available in the simulator."""
    for url in ('http://www.falstad.com/', 'http://lushprojects.com/'):
        anchor = f'<br><a href="{url}" target="_blank">{url}</a>'
        if source.count(anchor) != 1:
            raise ValueError('Review the CircuitJS author credits')
        source = source.replace(anchor, '')
    before = source.splitlines(keepends=True)
    removed = [line for line in before if line.lstrip().startswith(('<p>GitHub link to report issues', '<p style="font-size:9px">Source code ('))]
    if len(removed) != 3 or not all('https://github.com/' in line for line in removed):
        raise ValueError('Review the CircuitJS source and feedback links')
    download = '<p><a href="../corresponding-source.zip" download>Download corresponding source</a></p>\n'
    source = ''.join(download if line == removed[0] else line for line in before if line not in removed[1:])
    license_link = '<a href="http://www.gnu.org/licenses/" target="_blank">http://www.gnu.org/licenses/</a>'
    if source.count(license_link) != 1:
        raise ValueError('Review the CircuitJS license reference')
    return source.replace(license_link, '<a href="../COPYING.txt">GNU General Public License</a>')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--update-manifest', action='store_true', help='Review and regenerate explicit asset list')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='codi-circuitjs-') as temp:
        temp = pathlib.Path(temp)
        with urllib.request.urlopen(URL, timeout=60) as response:
            raw = response.read(50 * 1024 * 1024 + 1)
        if len(raw) > 50 * 1024 * 1024 or hashlib.sha256(raw).hexdigest() != SHA:
            raise RuntimeError('Pinned CircuitJS source hash mismatch')
        archive = temp / 'source.tar.gz'
        archive.write_bytes(raw)
        with tarfile.open(archive) as f:
            f.extractall(temp, filter='data')
        root = temp / ('circuitjs1-' + REV)
        html = root / 'ts/circuitjs.html'
        lines = [line for line in html.read_text().splitlines() if 'dropbox.com' not in line and 'manifest' not in line]
        html.write_text('\n'.join(lines) + '\n')
        about = root / 'ts/circuitjs/about.html'
        about.write_text(workspace_about(about.read_text()))
        sidebar = root / 'ts/UIManager.ts'
        text = sidebar.read_text()
        # The pinned sidebar page is empty. The existing null-frame path
        # appends component controls directly to the sidebar.
        empty_frame = """        this.iFrame = document.createElement('iframe');
        this.iFrame.src = 'iframe.html';
        this.iFrame.style.width = UIManager.VERTICALPANELWIDTH + 'px';
        this.iFrame.style.height = '100px';
        this.iFrame.scrolling = 'no';
        this.verticalPanel.appendChild(this.iFrame);
"""
        if text.count(empty_frame) != 1 or (root / 'ts/iframe.html').read_bytes() != b'':
            raise RuntimeError('Unexpected CircuitJS sidebar frame')
        sidebar.write_text(text.replace(empty_frame, ''))
        command = root / 'ts/CommandManager.ts'
        text = command.read_text()
        if text.count(ORIGINAL) != 1:
            raise RuntimeError('CircuitJS save integration patch did not match')
        text = text.replace(ORIGINAL, REPLACEMENT)
        upstream_examples = '''        if (menu == "circuits" && item.indexOf("setup ") == 0) {
            this.app.undoManager?.pushUndo();
            const sp = item.indexOf(' ', 6);
            this.app.menus.readSetupFile(item.substring(6, sp), item.substring(sp + 1));
        }
        if (item == "newblankcircuit") {
            this.app.undoManager?.pushUndo();
            this.app.menus.readSetupFile("blank.txt", "Blank Circuit");
        }'''
        if text.count(upstream_examples) != 1:
            raise RuntimeError('CircuitJS library example integration patch did not match')
        text = text.replace(upstream_examples, '''        if (menu == "circuits" && item.indexOf("setup ") == 0) {
            const sp = item.indexOf(' ', 6);
            window.parent.postMessage({codiCircuitLibrary: item.substring(6, sp)}, window.location.origin);
        }
        if (item == "newblankcircuit")
            window.parent.postMessage({codiCircuitLibrary: "blank.txt"}, window.location.origin);''')
        original_open = '''        if (item == "importfromlocalfile") {
            this.app.undoManager?.pushUndo();
            if (CirSim.isElectron())
                CommandManager.electronOpenFile();
            else
                this.app.ui?.loadFileInput?.element.click();
        }'''
        original_dropbox = '''        if (item == "importfromdropbox")
            CirSim.dialogShowing = new (window as any).ImportFromDropboxDialog(this.app);'''
        if text.count(original_open) != 1 or text.count(original_dropbox) != 1:
            raise RuntimeError('CircuitJS open or Dropbox integration patch did not match')
        text = text.replace(original_open, '''        if (item == "importfromlocalfile") {
            window.parent.postMessage({codiCircuitOpen: true}, window.location.origin);
        }
        if (item == "codi-save-as")
            window.parent.postMessage({codiCircuitSaveAs: true}, window.location.origin);
        if (item.startsWith("codi-example-"))
            window.parent.postMessage({codiCircuitExample: item.substring(13)}, window.location.origin);''').replace(original_dropbox, '        // Dropbox is not part of the desktop account workflow.')
        png_export = '''        if (item == "exportasimage")
            this.app.imageExporter?.doExportAsImage();'''
        svg_export = '''        if (item == "exportassvg")
            this.app.imageExporter?.doExportAsSVG();'''
        if text.count(png_export) != 1 or text.count(svg_export) != 1:
            raise RuntimeError('CircuitJS image export patch did not match')
        text = text.replace(png_export, '''        if (item == "exportasimage") {
            try {
                const data = this.app.imageExporter?.getCircuitAsCanvas(1).toDataURL("image/png");
                window.parent.postMessage({codiCircuitExport: {format: "png", data}}, window.location.origin);
            } catch (_) {
                window.parent.postMessage({codiCircuitExportError: true}, window.location.origin);
            }
        }''').replace(svg_export, '''        if (item == "exportassvg") {
            try {
                const data = this.app.imageExporter?.getCircuitAsSVG();
                window.parent.postMessage({codiCircuitExport: {format: "svg", data}}, window.location.origin);
            } catch (_) {
                window.parent.postMessage({codiCircuitExportError: true}, window.location.origin);
            }
        }''')
        command.write_text(text)
        menus = root / 'ts/Menus.ts'
        text = menus.read_text()
        open_label = 'shortcutHtml("folder", "Open File...", Locale.LS(ck + "O")), "file", "importfromlocalfile"'
        dropbox = '''        fileMenu.addMenuItem(this.importFromDropboxItem,
            iconHtml("dropbox", "Import From Dropbox..."), "file", "importfromdropbox");
'''
        if text.count(open_label) != 1 or text.count(dropbox) != 1:
            raise RuntimeError('CircuitJS File menu patch did not match')
        text = text.replace(open_label, 'shortcutHtml("folder", "Open from My files...", Locale.LS(ck + "O")), "file", "importfromlocalfile"').replace(dropbox, '')
        save_label = 'shortcutHtml("floppy", "Save As...", Locale.LS(ck + "S")), "file", "exportaslocalfile"'
        if text.count(save_label) != 1:
            raise RuntimeError('CircuitJS save menu patch did not match')
        text = text.replace(save_label, 'shortcutHtml("floppy", "Save", Locale.LS(ck + "S")), "file", "exportaslocalfile"')
        marker = '        fileMenu.addMenuItem(this.exportAsUrlItem,'
        if text.count(marker) != 1:
            raise RuntimeError('CircuitJS menu insertion point did not match')
        menus.write_text(text.replace(marker, '''        fileMenu.addCommand(iconHtml("floppy", "Save As to My files..."), "file", "codi-save-as");
        fileMenu.addCommand(iconHtml("doc-new", "Example: Voltage divider"), "file", "codi-example-divider");
        fileMenu.addCommand(iconHtml("doc-new", "Example: RC low-pass filter"), "file", "codi-example-filter");
        fileMenu.addCommand(iconHtml("doc-new", "Example: Half-wave rectifier"), "file", "codi-example-rectifier");
''' + marker))
        palette = root / 'ts/CommandPaletteRegistry.ts'
        text = palette.read_text()
        dropbox_command = '        CommandPaletteRegistry.add("file:importfromdropbox", "Import From Dropbox...", "File", "import dropbox", "file", "importfromdropbox");\n'
        if text.count(dropbox_command) != 1:
            raise RuntimeError('CircuitJS Dropbox palette patch did not match')
        palette.write_text(text.replace(dropbox_command, ''))
        simulator = root / 'ts/CirSim.ts'
        text = simulator.read_text()
        dropbox_import = "        await import('./ImportFromDropboxDialog');\n"
        dropbox_link = '''                (window as any).ImportFromDropboxDialog?.setSim(this);
                (window as any).ImportFromDropboxDialog?.doImportDropboxLink(this.startCircuitLink, false);
'''
        if text.count(dropbox_import) != 1 or text.count(dropbox_link) != 1:
            raise RuntimeError('CircuitJS Dropbox startup patch did not match')
        simulator.write_text(text.replace(dropbox_import, '').replace(dropbox_link, ''))
        interface = root / 'ts/JSInterface.ts'
        text = interface.read_text()
        marker = '            exportCircuit:  () => that.dumpCircuit(),'
        if text.count(marker) != 1:
            raise RuntimeError('CircuitJS design-only export patch did not match')
        interface.write_text(text.replace(marker, marker + '\n            exportCircuitDesign: () => that.app.dumpCircuit(false),'))
        main = root / 'ts/main.ts'
        text = main.read_text()
        marker = "import.meta.env.PROD && 'serviceWorker' in navigator"
        if text.count(marker) != 2:
            raise RuntimeError('CircuitJS service-worker integration patch did not match')
        main.write_text(text.replace(marker, "false && " + marker))
        subprocess.run(['npm','ci','--ignore-scripts','--no-audit','--no-fund'], cwd=root / 'ts', check=True)
        subprocess.run(['npm','run','build'], cwd=root / 'ts', check=True)
        dest = HERE / 'node_modules/circuitjs-build'
        shutil.rmtree(dest, ignore_errors=True)
        dest.mkdir(parents=True)
        shutil.copy2(root / 'ts/dist/circuitjs.html',dest)
        shutil.copytree(root / 'ts/dist/circuitjs',dest / 'circuitjs')
        shutil.copy2(root / 'COPYING.txt',dest / 'COPYING.txt')
        shutil.copy2(root / 'ts/node_modules/lz-string/LICENSE',dest / 'LZ-STRING-LICENSE.txt')
        shutil.copy2(HERE / 'notices/SIL-OFL-1.1.txt',dest / 'SIL-OFL-1.1.txt')
        # Write/check the manifest before archiving integration source, so the
        # included app.json is the one that describes this generated build.
        assets = sorted(['node_modules/circuitjs-build/' + p.relative_to(dest).as_posix() for p in dest.rglob('*') if p.is_file()] + ['node_modules/circuitjs-build/corresponding-source.zip'])
        manifest = {'assets': assets}
        manifest_path = HERE / 'app.json'
        if args.update_manifest:
            manifest_path.write_text(json.dumps(manifest,indent=2) + '\n')
        elif not manifest_path.exists() or json.loads(manifest_path.read_text()) != manifest:
            raise RuntimeError('Generated assets differ from app.json; inspect and use --update-manifest')
        # Keep the exact original source, our applied changes and runtime dependency
        # source next to the binary so the release can supply corresponding source.
        with zipfile.ZipFile(dest / 'corresponding-source.zip','w',compression=zipfile.ZIP_DEFLATED) as z:
            def add(name, data):
                info = zipfile.ZipInfo(name, date_time=(1980,1,1,0,0,0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                z.writestr(info, data)
            add('upstream-circuitjs-source.tar.gz',raw)
            add('integration/circuitjs.html',html.read_bytes())
            add('integration/circuitjs/about.html',about.read_bytes())
            add('integration/CommandManager.ts',command.read_bytes())
            add('integration/Menus.ts',menus.read_bytes())
            add('integration/CommandPaletteRegistry.ts',palette.read_bytes())
            add('integration/CirSim.ts',simulator.read_bytes())
            add('integration/JSInterface.ts',interface.read_bytes())
            add('integration/UIManager.ts',sidebar.read_bytes())
            add('integration/main.ts',main.read_bytes())
            for file in sorted((root / 'ts/node_modules/lz-string').rglob('*')):
                if file.is_file() and not file.is_symlink():
                    add('runtime-dependencies/lz-string/' + file.relative_to(root / 'ts/node_modules/lz-string').as_posix(),file.read_bytes())
            for name in ['prepare.py','index.mjs','style.css','examples.mjs','README.md','app.json','notices/SIL-OFL-1.1.txt']:
                path = HERE / name
                if path.exists(): add('desktop-integration/' + name,path.read_bytes())
        print(f'Prepared {len(assets)} pinned CircuitJS assets in {dest}')

if __name__ == '__main__':
    main()
