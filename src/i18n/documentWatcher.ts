/// <reference types="node" />

import { existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as vscode from 'vscode';
import { loadI18nFiles } from './store';

export function registerSortOnSave(): vscode.Disposable {
    return vscode.workspace.onWillSaveTextDocument(event => {
        const { document } = event;
        const { uri } = document;
        if (!vscode.workspace.isTrusted || uri.scheme !== 'file' || !uri.fsPath.endsWith('.properties')) {
            return;
        }

        const folder = vscode.workspace.getWorkspaceFolder(uri);
        if (!folder || !vscode.workspace.getConfiguration('fineI18nTool', uri).get<boolean>('sortOnSave')) {
            return;
        }

        const root = folder.uri.fsPath;
        if (!relative(root, uri.fsPath).startsWith(join('assets', 'locale') + sep)) {
            return;
        }

        const script = join(root, 'libs', 'governance', 'intl.sort.mjs');
        if (existsSync(script)) {
            event.waitUntil(getSortEdits(document, script));
        }
    });
}

export async function getSortEdits(document: vscode.TextDocument, script: string): Promise<vscode.TextEdit[]> {
    const version = document.version;
    const text = document.getText();
    try {
        // 由扩展宿主加载当前工作区的模块，避免 webpack 将项目脚本打进插件。
        const { sortProperties } = await import(/* webpackIgnore: true */ pathToFileURL(script).href);
        const sorted = sortProperties(text);
        if (typeof sorted !== 'string' || sorted === text || document.version !== version || document.isClosed) {
            return [];
        }

        const range = new vscode.Range(document.positionAt(0), document.positionAt(text.length));
        return [vscode.TextEdit.replace(range, sorted)];
    } catch (error) {
        console.error('[fine-i18n-tool] 国际化排序失败，保留原文', error);
        return [];
    }
}

export function registerI18nDocumentsLoad(): vscode.Disposable {
    return vscode.workspace.onDidSaveTextDocument((doc) => {
        if (doc.fileName.endsWith('.properties')) {
            void loadI18nFiles([doc.uri]);
        }
    });
}
