/* Minimal brotli file-to-stdout decompressor using libbrotlidec. */
#include <brotli/decode.h>
#include <stdint.h>
#include <stdio.h>

#define CHUNK_SIZE 65536

int main(int argc, char **argv) {
    if (argc != 2) {
        fprintf(stderr, "Usage: %s <file.br>\n", argv[0]);
        return 2;
    }

    FILE *fp = fopen(argv[1], "rb");
    if (!fp) {
        perror(argv[1]);
        return 1;
    }

    BrotliDecoderState *state = BrotliDecoderCreateInstance(NULL, NULL, NULL);
    if (!state) {
        fclose(fp);
        return 1;
    }

    uint8_t in_buf[CHUNK_SIZE];
    uint8_t out_buf[CHUNK_SIZE];
    size_t avail_in = 0;
    const uint8_t *next_in = in_buf;
    BrotliDecoderResult result = BROTLI_DECODER_RESULT_NEEDS_MORE_INPUT;

    while (result != BROTLI_DECODER_RESULT_SUCCESS) {
        if (result == BROTLI_DECODER_RESULT_NEEDS_MORE_INPUT) {
            avail_in = fread(in_buf, 1, sizeof(in_buf), fp);
            if (avail_in == 0) {
                fprintf(stderr, "brotli-cat: unexpected EOF\n");
                BrotliDecoderDestroyInstance(state);
                fclose(fp);
                return 1;
            }
            next_in = in_buf;
        }

        size_t avail_out = sizeof(out_buf);
        uint8_t *next_out = out_buf;
        result = BrotliDecoderDecompressStream(
            state, &avail_in, &next_in, &avail_out, &next_out, NULL);

        size_t written = sizeof(out_buf) - avail_out;
        if (written > 0 && fwrite(out_buf, 1, written, stdout) != written) {
            perror("stdout");
            BrotliDecoderDestroyInstance(state);
            fclose(fp);
            return 1;
        }

        if (result == BROTLI_DECODER_RESULT_ERROR) {
            fprintf(stderr, "brotli-cat: decode error\n");
            BrotliDecoderDestroyInstance(state);
            fclose(fp);
            return 1;
        }
    }

    BrotliDecoderDestroyInstance(state);
    fclose(fp);
    return 0;
}
