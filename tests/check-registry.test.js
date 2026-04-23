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
const exec = require('@actions/exec');
const core = require('@actions/core');
const { getRegistry } = require('../src/registry');
const github = require('../src/github');

jest.mock('@actions/exec');
jest.mock('../src/registry');
jest.mock('../src/github');
jest.mock('@actions/core', () => ({
    setOutput: jest.fn()
}));
jest.mock('../src/attach-cli-rejection-handler', () => ({
    attachCliRejectionHandlerIfMain: jest.fn()
}));

const TEMPLATE_APPROVED = 'Approved';
const TEMPLATE_IN_VERIFICATION = 'InVerification';

function approvedTemplate (name, version, githubUrl = 'https://github.com/example/repo') {
    return {
        name,
        status: TEMPLATE_APPROVED,
        links: { github: githubUrl },
        latestVersion: version
    };
}

function loadCheckRegistry (registry) {
    getRegistry.mockReturnValue(registry);
    process.env.GITHUB_TOKEN = 'github-token';
    process.argv = ['node', 'check-registry.js', '100', 'adobe', 'aio-template-submission'];
    let mod;
    jest.isolateModules(() => {
        mod = require('../src/check-registry');
    });
    return mod;
}

beforeEach(() => {
    jest.clearAllMocks();
    getRegistry.mockReset();
    github.createRemoveIssue.mockReset();
    github.createUpdateIssue.mockReset();
    github.createComment.mockReset();
    exec.exec.mockReset();
    global.fetch = jest.fn();
    github.createRemoveIssue.mockResolvedValue(7001);
    github.createUpdateIssue.mockResolvedValue(8002);
    github.createComment.mockResolvedValue(1);
});

describe('check-registry.js helpers', () => {
    test('getLatestVersion parses stdout JSON from npm view', async () => {
        const { getLatestVersion, runPromise } = loadCheckRegistry([]);
        await runPromise;
        exec.exec.mockImplementation(async (cmd, args, options) => {
            options.listeners.stdout('"3.2.1"\n');
            return 0;
        });
        await expect(getLatestVersion('@scope/pkg')).resolves.toBe('3.2.1');
    });

    test('getLatestVersion throws when npm view fails', async () => {
        const { getLatestVersion, runPromise } = loadCheckRegistry([]);
        await runPromise;
        exec.exec.mockImplementation(async (cmd, args, options) => {
            options.listeners.stderr('npm ERR!');
            return 1;
        });
        await expect(getLatestVersion('@broken/pkg')).rejects.toThrow(/npm ERR!/);
    });

    test('checkUrlAvailability marks available on HTTP 200', async () => {
        global.fetch.mockResolvedValue({ status: 200 });
        const { checkUrlAvailability, runPromise } = loadCheckRegistry([]);
        await runPromise;
        await expect(checkUrlAvailability('https://example.com/repo')).resolves.toEqual({
            available: true,
            error: ''
        });
    });

    test('checkUrlAvailability records error on non-200 responses', async () => {
        global.fetch.mockResolvedValue({ status: 503 });
        const { checkUrlAvailability, runPromise } = loadCheckRegistry([]);
        await runPromise;
        await expect(checkUrlAvailability('https://example.com/missing')).resolves.toEqual({
            available: false,
            error: 'Error fetching "https://example.com/missing". Response code is 503'
        });
    });

    test('checkUrlAvailability records error when fetch rejects', async () => {
        global.fetch.mockRejectedValue(new Error('network down'));
        const { checkUrlAvailability, runPromise } = loadCheckRegistry([]);
        await runPromise;
        await expect(checkUrlAvailability('https://example.com/bad')).resolves.toEqual({
            available: false,
            error: 'Error occurred during fetching "https://example.com/bad". network down'
        });
    });
});

describe('check-registry.js main', () => {
    test('sets templates-to-process to 0 for an empty registry', async () => {
        const { runPromise } = loadCheckRegistry([]);
        await runPromise;
        expect(core.setOutput).toHaveBeenCalledWith('templates-to-process', 0);
    });

    test('skips templates that are still in verification', async () => {
        const registry = [
            { name: '@a/x', status: TEMPLATE_IN_VERIFICATION, links: { github: 'https://github.com/a/x' }, latestVersion: '1.0.0' }
        ];
        const { runPromise } = loadCheckRegistry(registry);
        await runPromise;
        expect(global.fetch).not.toHaveBeenCalled();
        expect(core.setOutput).toHaveBeenCalledWith('templates-to-process', 0);
    });

    test('does nothing when github and npm checks succeed for the same version', async () => {
        const tpl = approvedTemplate('@adobe/pkg', '2.0.0', 'https://github.com/adobe/pkg');
        global.fetch.mockResolvedValue({ status: 200 });
        exec.exec.mockImplementation(async (cmd, args, options) => {
            options.listeners.stdout('"2.0.0"\n');
            return 0;
        });
        const { runPromise } = loadCheckRegistry([tpl]);
        await runPromise;
        expect(github.createRemoveIssue).not.toHaveBeenCalled();
        expect(github.createUpdateIssue).not.toHaveBeenCalled();
        expect(core.setOutput).toHaveBeenCalledWith('templates-to-process', 0);
    });

    test('creates removal workflow when the github url is not available', async () => {
        const tpl = approvedTemplate('@adobe/pkg', '2.0.0', 'https://github.com/adobe/pkg');
        global.fetch.mockResolvedValue({ status: 404 });
        exec.exec.mockImplementation(async (cmd, args, options) => {
            options.listeners.stdout('"2.0.0"\n');
            return 0;
        });
        const { runPromise } = loadCheckRegistry([tpl]);
        await runPromise;
        expect(github.createRemoveIssue).toHaveBeenCalledWith('github-token', '@adobe/pkg', 'adobe', 'aio-template-submission');
        expect(github.createComment).toHaveBeenCalledTimes(2);
        expect(core.setOutput).toHaveBeenCalledWith('templates-to-process', 1);
    });

    test('creates removal workflow when npm view fails', async () => {
        const tpl = approvedTemplate('@adobe/pkg', '2.0.0', 'https://github.com/adobe/pkg');
        global.fetch.mockResolvedValue({ status: 200 });
        exec.exec.mockImplementation(async (cmd, args, options) => {
            options.listeners.stderr('npm failed');
            return 1;
        });
        const { runPromise } = loadCheckRegistry([tpl]);
        await runPromise;
        expect(github.createRemoveIssue).toHaveBeenCalled();
        expect(core.setOutput).toHaveBeenCalledWith('templates-to-process', 1);
        const firstComment = github.createComment.mock.calls[0][2];
        expect(firstComment).toContain('npm package is not available anymore');
        expect(firstComment).toContain('npm failed');
    });

    test('creates removal workflow with both github and npm failure details', async () => {
        const tpl = approvedTemplate('@adobe/pkg', '2.0.0', 'https://github.com/adobe/pkg');
        global.fetch.mockResolvedValue({ status: 500 });
        exec.exec.mockImplementation(async (cmd, args, options) => {
            options.listeners.stderr('npm failed');
            return 1;
        });
        const { runPromise } = loadCheckRegistry([tpl]);
        await runPromise;
        const firstComment = github.createComment.mock.calls[0][2];
        expect(firstComment).toContain('is not available anymore');
        expect(firstComment).toContain('Response code is 500');
        expect(firstComment).toContain('npm package is not available anymore');
    });

    test('creates update workflow when a newer npm version exists', async () => {
        const tpl = approvedTemplate('@adobe/pkg', '1.0.0', 'https://github.com/adobe/pkg');
        global.fetch.mockResolvedValue({ status: 200 });
        exec.exec.mockImplementation(async (cmd, args, options) => {
            options.listeners.stdout('"9.9.9"\n');
            return 0;
        });
        const { runPromise } = loadCheckRegistry([tpl]);
        await runPromise;
        expect(github.createUpdateIssue).toHaveBeenCalledWith('github-token', '@adobe/pkg', '9.9.9', 'adobe', 'aio-template-submission');
        expect(github.createComment).toHaveBeenCalledTimes(2);
        expect(core.setOutput).toHaveBeenCalledWith('templates-to-process', 1);
    });

    test('surfaces errors from getRegistry via core output', async () => {
        getRegistry.mockImplementationOnce(() => {
            throw new Error('cannot read registry');
        });
        let runPromise;
        jest.isolateModules(() => {
            process.env.GITHUB_TOKEN = 'github-token';
            process.argv = ['node', 'check-registry.js', '100', 'adobe', 'aio-template-submission'];
            ({ runPromise } = require('../src/check-registry'));
        });
        await expect(runPromise).rejects.toThrow('cannot read registry');
        expect(core.setOutput).toHaveBeenCalledWith('error', ':x: cannot read registry');
    });
});
