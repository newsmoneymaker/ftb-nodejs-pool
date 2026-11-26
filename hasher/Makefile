# ftbhash needs the FortuneBlock Core source tree that was built (headers plus the static libraries of its build) and its depends prefix:
#   FTB=/path/to/fortuneblock-src make        (default /root/claude/fortuneblock-src, HOST default x86_64-pc-linux-gnu)
# STATIC=-static makes a binary that runs on any Linux (build it where the node is built).
FTB ?= /root/claude/fortuneblock-src
HOST ?= x86_64-pc-linux-gnu
DEPS = $(FTB)/depends/$(HOST)
CXX ?= g++
STATIC ?=
SRC = $(FTB)/src
LIBS = $(SRC)/libfortuneblock_server.a $(SRC)/libfortuneblock_common.a $(SRC)/libfortuneblock_util.a $(SRC)/libfortuneblock_consensus.a \
  $(SRC)/crypto/libfortuneblock_crypto.a $(SRC)/crypto/libfortuneblock_crypto_sse41.a $(SRC)/crypto/libfortuneblock_crypto_avx2.a $(SRC)/crypto/libfortuneblock_crypto_x86_shani.a \
  $(SRC)/leveldb/libleveldb.a $(SRC)/leveldb/libmemenv.a $(SRC)/secp256k1/.libs/libsecp256k1.a $(SRC)/.libs/libunivalue.a \
  $(SRC)/dashbls/.libs/libdashbls.a $(SRC)/crc32c/libcrc32c.a $(SRC)/crc32c/libcrc32c_sse42.a
ftbhash: ftbhash.cpp
	$(CXX) -O2 -std=c++17 $(STATIC) -I$(SRC) -I$(SRC)/config -I$(DEPS)/include -o $@ $< -Wl,--start-group $(LIBS) -Wl,--end-group \
	  -L$(DEPS)/lib -lboost_filesystem-mt-s-x64 -lboost_thread-mt-s-x64 -lssl -lcrypto -levent_pthreads -levent -lgmp -ldb_cxx -lzmq -lbacktrace -lpthread -ldl
clean:
	rm -f ftbhash
