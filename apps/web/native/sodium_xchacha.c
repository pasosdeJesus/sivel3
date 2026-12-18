#include <node_api.h>
#include <sodium.h>
#include <string.h>

static napi_value fail(napi_env env, const char *code, const char *message) {
  napi_throw_error(env, code, message);
  return NULL;
}

static int get_buffer(napi_env env, napi_value value, unsigned char **data, size_t *len) {
  bool is_buffer = false;
  if (napi_is_buffer(env, value, &is_buffer) != napi_ok || !is_buffer) return 0;
  void *ptr = NULL;
  if (napi_get_buffer_info(env, value, &ptr, len) != napi_ok) return 0;
  *data = (unsigned char *)ptr;
  return 1;
}

static napi_value encrypt_fn(napi_env env, napi_callback_info info) {
  size_t argc = 3;
  napi_value argv[3];
  if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc != 3) {
    return fail(env, "EINVAL", "encrypt(plaintext, key, nonce) expects 3 buffers");
  }

  unsigned char *plaintext = NULL, *key = NULL, *nonce = NULL;
  size_t plaintext_len = 0, key_len = 0, nonce_len = 0;
  if (!get_buffer(env, argv[0], &plaintext, &plaintext_len) ||
      !get_buffer(env, argv[1], &key, &key_len) ||
      !get_buffer(env, argv[2], &nonce, &nonce_len)) {
    return fail(env, "EINVAL", "encrypt arguments must be Buffers");
  }
  if (key_len != crypto_aead_xchacha20poly1305_ietf_KEYBYTES) {
    return fail(env, "EINVAL", "key must be 32 bytes");
  }
  if (nonce_len != crypto_aead_xchacha20poly1305_ietf_NPUBBYTES) {
    return fail(env, "EINVAL", "nonce must be 24 bytes");
  }
  if (sodium_init() < 0) return fail(env, "EIO", "sodium_init failed");

  size_t out_len = plaintext_len + crypto_aead_xchacha20poly1305_ietf_ABYTES;
  unsigned char *out = malloc(out_len ? out_len : 1);
  if (!out) return fail(env, "ENOMEM", "out of memory");
  unsigned long long ciphertext_len = 0;
  int rc = crypto_aead_xchacha20poly1305_ietf_encrypt(
      out, &ciphertext_len, plaintext, plaintext_len, NULL, 0, NULL, nonce, key);
  if (rc != 0) {
    free(out);
    return fail(env, "EIO", "xchacha20-poly1305 encrypt failed");
  }

  napi_value result;
  napi_status st = napi_create_buffer_copy(env, (size_t)ciphertext_len, out, NULL, &result);
  free(out);
  if (st != napi_ok) return fail(env, "EIO", "could not create result Buffer");
  return result;
}

static napi_value decrypt_fn(napi_env env, napi_callback_info info) {
  size_t argc = 3;
  napi_value argv[3];
  if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc != 3) {
    return fail(env, "EINVAL", "decrypt(ciphertext, key, nonce) expects 3 buffers");
  }

  unsigned char *ciphertext = NULL, *key = NULL, *nonce = NULL;
  size_t ciphertext_len = 0, key_len = 0, nonce_len = 0;
  if (!get_buffer(env, argv[0], &ciphertext, &ciphertext_len) ||
      !get_buffer(env, argv[1], &key, &key_len) ||
      !get_buffer(env, argv[2], &nonce, &nonce_len)) {
    return fail(env, "EINVAL", "decrypt arguments must be Buffers");
  }
  if (key_len != crypto_aead_xchacha20poly1305_ietf_KEYBYTES) {
    return fail(env, "EINVAL", "key must be 32 bytes");
  }
  if (nonce_len != crypto_aead_xchacha20poly1305_ietf_NPUBBYTES) {
    return fail(env, "EINVAL", "nonce must be 24 bytes");
  }
  if (ciphertext_len < crypto_aead_xchacha20poly1305_ietf_ABYTES) {
    return fail(env, "EINVAL", "ciphertext is shorter than the authentication tag");
  }
  if (sodium_init() < 0) return fail(env, "EIO", "sodium_init failed");

  size_t out_len = ciphertext_len - crypto_aead_xchacha20poly1305_ietf_ABYTES;
  unsigned char *out = malloc(out_len ? out_len : 1);
  if (!out) return fail(env, "ENOMEM", "out of memory");
  unsigned long long plaintext_len = 0;
  int rc = crypto_aead_xchacha20poly1305_ietf_decrypt(
      out, &plaintext_len, NULL, ciphertext, ciphertext_len, NULL, 0, nonce, key);
  if (rc != 0) {
    free(out);
    return fail(env, "EIO", "xchacha20-poly1305 authentication failed");
  }

  napi_value result;
  napi_status st = napi_create_buffer_copy(env, (size_t)plaintext_len, out, NULL, &result);
  free(out);
  if (st != napi_ok) return fail(env, "EIO", "could not create result Buffer");
  return result;
}

NAPI_MODULE_INIT() {
  napi_value fn;
  napi_create_function(env, "encrypt", NAPI_AUTO_LENGTH, encrypt_fn, NULL, &fn);
  napi_set_named_property(env, exports, "encrypt", fn);
  napi_create_function(env, "decrypt", NAPI_AUTO_LENGTH, decrypt_fn, NULL, &fn);
  napi_set_named_property(env, exports, "decrypt", fn);
  return exports;
}
