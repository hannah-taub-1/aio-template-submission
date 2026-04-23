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

/**
 * When the script is executed as the Node entry module, attach a rejection handler so
 * the process exits with code 1 if the script's root promise rejects.
 *
 * @param {Promise<unknown>} runPromise root async work for the CLI script
 * @param {boolean} isMainModule pass `require.main === module` from the CLI script file
 * @returns {void}
 */
function attachCliRejectionHandlerIfMain (runPromise, isMainModule) {
    if (isMainModule) {
        runPromise.catch(() => {
            process.exitCode = 1;
        });
    }
}

module.exports = {
    attachCliRejectionHandlerIfMain
};
