/*
Copyright 2022 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License. You may obtain a copy
of the License at http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software distributed under
the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
OF ANY KIND, either express or implied. See the License for the specific language
governing permissions and limitations under the License.
*/

const { describe, test, expect } = require('@jest/globals');
const path = require('path');
const { spawnSync } = require('child_process');

const repoRoot = path.join(__dirname, '..');

describe('CLI script entrypoints', () => {
    test('add-to-registry.js exits with code 1 when package path is invalid', () => {
        const script = path.join(repoRoot, 'src/add-to-registry.js');
        const res = spawnSync(process.execPath, [
            script,
            '/nonexistent/template/path',
            'https://github.com/example/repo',
            '@example/package',
            'false'
        ], {
            cwd: repoRoot,
            encoding: 'utf8'
        });
        expect(res.status).toBe(1);
    });

    test('update-template.js exits with code 1 when package path is invalid', () => {
        const script = path.join(repoRoot, 'src/update-template.js');
        const res = spawnSync(process.execPath, [
            script,
            '/nonexistent/template/path',
            'https://github.com/example/repo',
            '@example/package',
            'Approved'
        ], {
            cwd: repoRoot,
            encoding: 'utf8'
        });
        expect(res.status).toBe(1);
    });
});
