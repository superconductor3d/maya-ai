CC = gcc
CFLAGS = -O2 -std=c11 -Wall -Wextra
maat: maat.c rodin.c rodin.h
	$(CC) $(CFLAGS) -o maat maat.c rodin.c -lm
clean:
	rm -f maat rodin-disk.bin
