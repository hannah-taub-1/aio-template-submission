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

const { describe, test, expect, beforeEach } = require('@jest/globals');
const core = require('@actions/core');
const metadata = require('@adobe/aio-lib-template-validation');

jest.mock('@adobe/aio-lib-template-validation');
jest.mock('@actions/core', () => ({
    setOutput: jest.fn()
}));
jest.mock('../src/attach-cli-rejection-handler', () => ({
    attachCliRejectionHandlerIfMain: jest.fn()
}));

beforeEach(() => {
    jest.clearAllMocks();
});

describe('check-npm-package-metadata.js', () => {
    test('completes when template metadata validation has no failures', async () => {
        metadata.checkTemplateMetadata.mockResolvedValue({
            stats: { failures: 0 },
            failures: []
        });
        process.argv = ['node', 'check-npm-package-metadata.js', 'tests/templatePackage'];
        let runPromise;
        jest.isolateModules(() => {
            ({ runPromise } = require('../src/check-npm-package-metadata'));
        });
        await runPromise;
        expect(metadata.checkTemplateMetadata).toHaveBeenCalledWith('tests/templatePackage');
        expect(core.setOutput).not.toHaveBeenCalled();
    });

    test('sets error output and throws when validation reports failures', async () => {
        metadata.checkTemplateMetadata.mockResolvedValue({
            stats: { failures: 2 },
            failures: [
                {
                    description: 'install.yml',
                    errors: [
                        { message: 'missing field', suggestion: 'add the field' },
                        'plain-string-error'
                    ]
                },
                {
                    description: 'package.json',
                    errors: [
                        { message: 'bad name' }
                    ]
                }
            ]
        });
        process.argv = ['node', 'check-npm-package-metadata.js', 'tests/templatePackage'];
        let runPromise;
        jest.isolateModules(() => {
            ({ runPromise } = require('../src/check-npm-package-metadata'));
        });
        await expect(runPromise).rejects.toThrow(/missing field/);
        expect(core.setOutput).toHaveBeenCalledTimes(1);
        const payload = core.setOutput.mock.calls[0][1];
        expect(payload).toContain('missing field');
        expect(payload).toContain('add the field');
        expect(payload).toContain('plain-string-error');
        expect(payload).toContain('bad name');
    });

    test('sets error output and throws when checkTemplateMetadata rejects', async () => {
        metadata.checkTemplateMetadata.mockRejectedValue(new Error('metadata tool failed'));
        process.argv = ['node', 'check-npm-package-metadata.js', 'tests/templatePackage'];
        let runPromise;
        jest.isolateModules(() => {
            ({ runPromise } = require('../src/check-npm-package-metadata'));
        });
        await expect(runPromise).rejects.toThrow('metadata tool failed');
        expect(core.setOutput).toHaveBeenCalledWith('error', ':x: metadata tool failed');
    });
});
