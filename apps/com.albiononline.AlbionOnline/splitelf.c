/*
 * splitelf: Extract trailing archive data appended after an ELF64 executable.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

#include <elf.h>
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(int argc, char *argv[]) {
  if (argc < 3) {
    fprintf(stderr, "Usage: splitelf <input-elf> <output-file>\n");
    return 1;
  }

  int infd = open(argv[1], O_RDONLY);
  if (infd < 0) {
    perror("splitelf: open input");
    return 1;
  }

  int outfd = open(argv[2], O_WRONLY | O_CREAT | O_TRUNC, 0644);
  if (outfd < 0) {
    perror("splitelf: open output");
    close(infd);
    return 1;
  }

  Elf64_Ehdr header;
  ssize_t r = read(infd, &header, sizeof(header));
  if (r != (ssize_t)sizeof(header)) {
    fprintf(stderr, "splitelf: failed to read ELF64 header\n");
    close(infd);
    close(outfd);
    return 1;
  }

  off_t elf_size = (off_t)(header.e_shoff + (Elf64_Off)header.e_shentsize * header.e_shnum);
  if (lseek(infd, elf_size, SEEK_SET) != elf_size) {
    perror("splitelf: lseek");
    close(infd);
    close(outfd);
    return 1;
  }

  char buf[65536];
  for (;;) {
    ssize_t n = read(infd, buf, sizeof(buf));
    if (n < 0) {
      perror("splitelf: read");
      close(infd);
      close(outfd);
      return 1;
    }
    if (n == 0) {
      break;
    }
    ssize_t off = 0;
    while (off < n) {
      ssize_t w = write(outfd, buf + off, (size_t)(n - off));
      if (w < 0) {
        perror("splitelf: write");
        close(infd);
        close(outfd);
        return 1;
      }
      off += w;
    }
  }

  close(infd);
  close(outfd);
  return 0;
}
