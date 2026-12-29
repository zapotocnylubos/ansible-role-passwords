// What a person does in the web vault, with the cryptography of Bitwarden's documentation: the server never sees the
// password, only a hash of a key made from it.
//   node person.js sign-up|sign-in|set-up-2fa EMAIL     prints what the server answered
const c = require("node:crypto");
const [action, email] = process.argv.slice(2);
const url = process.env.URL, password = process.env.PASSWORD, iterations = 600000;

const masterKey = c.pbkdf2Sync(password, email, iterations, 32, "sha256");
const masterPasswordHash = c.pbkdf2Sync(masterKey, password, 1, 32, "sha256").toString("base64");

// The first of Bitwarden's formats: AES-256-CBC, then HMAC-SHA256.
function encrypt(data, key) {
  const iv = c.randomBytes(16), cipher = c.createCipheriv("aes-256-cbc", key.subarray(0, 32), iv);
  const text = Buffer.concat([cipher.update(data), cipher.final()]);
  const mac = c.createHmac("sha256", key.subarray(32)).update(iv).update(text).digest();
  return `2.${[iv, text, mac].map((part) => part.toString("base64")).join("|")}`;
}

// HKDF's second half alone, which node does not offer.
const expand = (info) => c.createHmac("sha256", masterKey).update(info).update(Buffer.from([1])).digest();

// The six digits an authenticator app shows for a key.
function code(key) {
  const bits = [...key].map((char) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char).toString(2).padStart(5, "0")).join("");
  const bytes = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = c.createHmac("sha1", bytes).update(time).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6, "0");
}

async function post(path, body, headers = {}) {
  // Without a version it refuses to sign anyone in.
  headers = { "Bitwarden-Client-Version": "2026.11.2", ...headers };
  const form = body instanceof URLSearchParams;
  const answer = await fetch(url + path, {
    method: "POST",
    headers: form ? headers : { "Content-Type": "application/json", Accept: "application/json", ...headers },
    body: form ? body : JSON.stringify(body),
  });
  const text = await answer.text();
  return { status: answer.status, body: text ? JSON.parse(text) : null };
}

async function signUp() {
  const asked = await post("/identity/accounts/register/send-verification-email", { email, name: "Test" });
  if (asked.status !== 200) return { status: asked.status };
  const key = c.randomBytes(64);
  const pair = c.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "der" },
    privateKeyEncoding: { type: "pkcs8", format: "der" },
  });
  return post("/identity/accounts/register/finish", {
    email, masterPasswordHash, kdf: 0, kdfIterations: iterations,
    emailVerificationToken: asked.body,
    userSymmetricKey: encrypt(key, Buffer.concat([expand("enc"), expand("mac")])),
    userAsymmetricKeys: { publicKey: pair.publicKey.toString("base64"), encryptedPrivateKey: encrypt(pair.privateKey, key) },
  });
}

const signIn = () => post("/identity/connect/token", new URLSearchParams({
  grant_type: "password", username: email, password: masterPasswordHash, scope: "api offline_access", client_id: "web",
  deviceType: "9", deviceIdentifier: c.randomUUID(), deviceName: "test",
}));

async function setUp2fa() {
  const headers = { Authorization: `Bearer ${(await signIn()).body.access_token}` };
  const { body } = await post("/api/two-factor/get-authenticator", { masterPasswordHash }, headers);
  return post("/api/two-factor/authenticator", {
    key: body.authenticator.key, token: code(body.authenticator.key), userVerificationToken: body.userVerificationToken,
  }, headers);
}

({ "sign-up": signUp, "sign-in": signIn, "set-up-2fa": setUp2fa })[action]().then(({ status, body }) => {
  const token = process.env.SHOW_TOKEN && body.access_token;
  console.log(JSON.stringify({ status, token, twoStep: Boolean(body && body.TwoFactorProviders2), message: body && body.message }));
});
