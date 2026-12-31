cmake_minimum_required(VERSION 3.14)
project(parsis_offline_assistant LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

if(ANDROID_ABI STREQUAL "arm64-v8a")
    # Keep the optional local model engine out of 32-bit and x86 packages.
    # The base Parsis app remains installable on older 32-bit Android devices.
    set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_COMMON OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_APP OFF CACHE BOOL "" FORCE)
    set(LLAMA_OPENSSL OFF CACHE BOOL "" FORCE)
    set(LLAMA_CURL OFF CACHE BOOL "" FORCE)
    set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
    set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
    set(GGML_BACKEND_DL OFF CACHE BOOL "" FORCE)
    set(GGML_CPU_ALL_VARIANTS OFF CACHE BOOL "" FORCE)

    if(NOT EXISTS "${CMAKE_CURRENT_LIST_DIR}/llama.cpp/CMakeLists.txt")
        message(FATAL_ERROR "Pinned llama.cpp source was not staged by the Android workflow")
    endif()

    # Android NDK exposes madvise() but not the POSIX posix_madvise()
    # wrapper/constants used by this pinned llama.cpp revision.
    # Patch only the staged Android source; retain mmap and its advice semantics.
    set(LLAMA_MMAP_SOURCE "${CMAKE_CURRENT_LIST_DIR}/llama.cpp/src/llama-mmap.cpp")
    file(READ "${LLAMA_MMAP_SOURCE}" LLAMA_MMAP_TEXT)
    string(FIND "${LLAMA_MMAP_TEXT}" "posix_madvise(" LLAMA_POSIX_MADVISE_OFFSET)
    if(LLAMA_POSIX_MADVISE_OFFSET EQUAL -1)
        message(FATAL_ERROR "Pinned llama.cpp mmap source changed: posix_madvise call not found")
    endif()
    string(REPLACE "posix_madvise(" "madvise(" LLAMA_MMAP_TEXT "${LLAMA_MMAP_TEXT}")
    string(REPLACE "POSIX_MADV_WILLNEED" "MADV_WILLNEED" LLAMA_MMAP_TEXT "${LLAMA_MMAP_TEXT}")
    string(REPLACE "POSIX_MADV_RANDOM" "MADV_RANDOM" LLAMA_MMAP_TEXT "${LLAMA_MMAP_TEXT}")
    file(WRITE "${LLAMA_MMAP_SOURCE}" "${LLAMA_MMAP_TEXT}")

    add_subdirectory(llama.cpp llama-build)

    add_library(parsis-offline SHARED offline_llm.cpp)
    target_include_directories(parsis-offline PRIVATE
        "${CMAKE_CURRENT_LIST_DIR}/llama.cpp/include"
        "${CMAKE_CURRENT_LIST_DIR}/llama.cpp/ggml/include")
    target_compile_options(parsis-offline PRIVATE -O3 -fno-exceptions)
    target_link_libraries(parsis-offline PRIVATE llama android log)
else()
    # Stub keeps the main application installable on 32-bit / x86 devices.
    add_library(parsis-offline SHARED offline_stub.cpp)
    target_link_libraries(parsis-offline PRIVATE log)
endif()
