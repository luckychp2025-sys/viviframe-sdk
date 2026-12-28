import {test} from 'node:test';import assert from 'node:assert/strict';
import * as sdk from 'sei-avatar-sdk';
test('public candidate API exports reusable runtime, model loader and provider',()=>{
 for(const name of ['AvatarRuntime','loadAvatarFile','createMorphDriver','askProvider','normalizeReply'])assert.equal(typeof sdk[name],'function');
});
