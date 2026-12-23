import { test } from "node:test";
import assert from "node:assert/strict";
import { isOwnApi } from "../src/utils/api-origin.ts";
const base="https://local.example/app";
for (const s of ["/api/vampiee/chat","https://local.example/api/vampiee/health"]) test("same origin: "+s,()=>assert.equal(isOwnApi(s,base),true));
for(const s of ["https://external.example/api/vampiee/chat","//external.example/api/x","https://local.example.evil.example/api/x","/assets/api/x","http://local.example/api/x","javascript:alert(1)"]) test("reject: "+s,()=>assert.equal(isOwnApi(s,base),false));
