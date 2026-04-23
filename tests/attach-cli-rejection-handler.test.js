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
const { attachCliRejectionHandlerIfMain } = require('../src/attach-cli-rejection-handler');

describe('attach-cli-rejection-handler', () => {
    test('does nothing when not running as the Node entry module', async () => {
        const previousExitCode = process.exitCode;
        process.exitCode = 0;
        const p = Promise.reject(new Error('boom'));
        attachCliRejectionHandlerIfMain(p, false);
        await expect(p).rejects.toThrow('boom');
        expect(process.exitCode).toBe(0);
        process.exitCode = previousExitCode;
    });

    test('sets process.exitCode when running as the Node entry module and promise rejects', async () => {
        const previousExitCode = process.exitCode;
        process.exitCode = 0;
        let rejectFn;
        const p = new Promise((_, reject) => {
            rejectFn = reject;
        });
        attachCliRejectionHandlerIfMain(p, true);
        rejectFn(new Error('cli failed'));
        await expect(p).rejects.toThrow('cli failed');
        await new Promise((resolve) => setImmediate(resolve));
        expect(process.exitCode).toBe(1);
        process.exitCode = previousExitCode;
    });

    test('does not set exitCode when the promise resolves', async () => {
        const previousExitCode = process.exitCode;
        process.exitCode = 0;
        const p = Promise.resolve();
        attachCliRejectionHandlerIfMain(p, true);
        await p;
        expect(process.exitCode).toBe(0);
        process.exitCode = previousExitCode;
    });
});
