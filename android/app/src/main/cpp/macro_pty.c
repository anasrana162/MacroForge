#include <errno.h>
#include <fcntl.h>
#include <jni.h>
#include <signal.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/wait.h>
#include <termios.h>
#include <unistd.h>

static int open_pty_master(char *slave_name_out, size_t slave_name_cap) {
    int ptm = open("/dev/ptmx", O_RDWR | O_CLOEXEC);
    if (ptm < 0) return -1;
    if (grantpt(ptm) != 0 || unlockpt(ptm) != 0) {
        close(ptm);
        return -1;
    }
    if (ptsname_r(ptm, slave_name_out, slave_name_cap) != 0) {
        close(ptm);
        return -1;
    }
    return ptm;
}

static char **jstring_array_to_c(JNIEnv *env, jobjectArray arr) {
    if (arr == NULL) {
        char **empty = (char **)calloc(1, sizeof(char *));
        return empty;
    }
    jsize len = (*env)->GetArrayLength(env, arr);
    char **out = (char **)calloc((size_t)len + 1, sizeof(char *));
    if (!out) return NULL;
    for (jsize i = 0; i < len; i++) {
        jstring s = (jstring)(*env)->GetObjectArrayElement(env, arr, i);
        if (s != NULL) {
            const char *utf = (*env)->GetStringUTFChars(env, s, NULL);
            out[i] = utf ? strdup(utf) : strdup("");
            if (utf) (*env)->ReleaseStringUTFChars(env, s, utf);
            (*env)->DeleteLocalRef(env, s);
        } else {
            out[i] = strdup("");
        }
    }
    out[len] = NULL;
    return out;
}

static void free_c_array(char **arr) {
    if (!arr) return;
    for (size_t i = 0; arr[i] != NULL; i++) {
        free(arr[i]);
    }
    free(arr);
}

JNIEXPORT jintArray JNICALL
Java_com_macroforge_linux_NativePty_createSubprocess(
        JNIEnv *env,
        jobject thiz,
        jstring jCmd,
        jstring jCwd,
        jobjectArray jArgs,
        jobjectArray jEnvVars,
        jint rows,
        jint cols) {
    (void)thiz;
    const char *cmd = (*env)->GetStringUTFChars(env, jCmd, NULL);
    const char *cwd = (*env)->GetStringUTFChars(env, jCwd, NULL);
    char **argv = jstring_array_to_c(env, jArgs);
    char **envp = jstring_array_to_c(env, jEnvVars);

    char slave_name[128];
    int ptm = open_pty_master(slave_name, sizeof(slave_name));
    if (ptm < 0) {
        (*env)->ReleaseStringUTFChars(env, jCmd, cmd);
        (*env)->ReleaseStringUTFChars(env, jCwd, cwd);
        free_c_array(argv);
        free_c_array(envp);
        return NULL;
    }

    struct winsize ws;
    memset(&ws, 0, sizeof(ws));
    ws.ws_row = (unsigned short)(rows > 0 ? rows : 32);
    ws.ws_col = (unsigned short)(cols > 0 ? cols : 80);
    ioctl(ptm, TIOCSWINSZ, &ws);

    pid_t pid = fork();
    if (pid < 0) {
        close(ptm);
        (*env)->ReleaseStringUTFChars(env, jCmd, cmd);
        (*env)->ReleaseStringUTFChars(env, jCwd, cwd);
        free_c_array(argv);
        free_c_array(envp);
        return NULL;
    }

    if (pid == 0) {
        // Child process: detach into new session & attach PTY slave as stdin/stdout/stderr
        setsid();
        int pts = open(slave_name, O_RDWR);
        if (pts < 0) _exit(126);

        ioctl(pts, TIOCSCTTY, 0);
        ioctl(pts, TIOCSWINSZ, &ws);

        struct termios tios;
        if (tcgetattr(pts, &tios) == 0) {
            tios.c_iflag |= IUTF8;
            tios.c_lflag |= (ICANON | ECHO | ECHOE | ECHOK | ISIG);
            tios.c_oflag |= (OPOST | ONLCR);
            tcsetattr(pts, TCSANOW, &tios);
        }

        dup2(pts, STDIN_FILENO);
        dup2(pts, STDOUT_FILENO);
        dup2(pts, STDERR_FILENO);
        if (pts > STDERR_FILENO) close(pts);
        close(ptm);

        // Reset signal handlers to default so Ctrl+C (SIGINT) works naturally
        signal(SIGINT, SIG_DFL);
        signal(SIGQUIT, SIG_DFL);
        signal(SIGPIPE, SIG_DFL);
        signal(SIGTERM, SIG_DFL);
        signal(SIGCHLD, SIG_DFL);

        if (cwd && cwd[0] != '\0') {
            (void)chdir(cwd);
        }
        execve(cmd, argv, envp);
        _exit(127);
    }

    (*env)->ReleaseStringUTFChars(env, jCmd, cmd);
    (*env)->ReleaseStringUTFChars(env, jCwd, cwd);
    free_c_array(argv);
    free_c_array(envp);

    jintArray res = (*env)->NewIntArray(env, 2);
    if (res != NULL) {
        jint pair[2] = { (jint)ptm, (jint)pid };
        (*env)->SetIntArrayRegion(env, res, 0, 2, pair);
    }
    return res;
}

JNIEXPORT void JNICALL
Java_com_macroforge_linux_NativePty_setPtyWindowSize(
        JNIEnv *env,
        jobject thiz,
        jint fd,
        jint rows,
        jint cols) {
    (void)env;
    (void)thiz;
    if (fd < 0) return;
    struct winsize ws;
    memset(&ws, 0, sizeof(ws));
    ws.ws_row = (unsigned short)(rows > 0 ? rows : 32);
    ws.ws_col = (unsigned short)(cols > 0 ? cols : 80);
    ioctl(fd, TIOCSWINSZ, &ws);
}

JNIEXPORT jint JNICALL
Java_com_macroforge_linux_NativePty_readFd(
        JNIEnv *env,
        jobject thiz,
        jint fd,
        jbyteArray buf) {
    (void)thiz;
    if (fd < 0 || buf == NULL) return -1;
    jsize cap = (*env)->GetArrayLength(env, buf);
    jbyte *ptr = (*env)->GetByteArrayElements(env, buf, NULL);
    if (!ptr) return -1;
    ssize_t n = read(fd, ptr, (size_t)cap);
    (*env)->ReleaseByteArrayElements(env, buf, ptr, 0);
    return (jint)n;
}

JNIEXPORT jint JNICALL
Java_com_macroforge_linux_NativePty_writeFd(
        JNIEnv *env,
        jobject thiz,
        jint fd,
        jbyteArray data,
        jint length) {
    (void)thiz;
    if (fd < 0 || data == NULL || length <= 0) return -1;
    jbyte *ptr = (*env)->GetByteArrayElements(env, data, NULL);
    if (!ptr) return -1;
    ssize_t n = write(fd, ptr, (size_t)length);
    (*env)->ReleaseByteArrayElements(env, data, ptr, JNI_ABORT);
    return (jint)n;
}

JNIEXPORT void JNICALL
Java_com_macroforge_linux_NativePty_closeFd(JNIEnv *env, jobject thiz, jint fd) {
    (void)env;
    (void)thiz;
    if (fd >= 0) close(fd);
}

JNIEXPORT void JNICALL
Java_com_macroforge_linux_NativePty_killProcess(JNIEnv *env, jobject thiz, jint pid, jint sig) {
    (void)env;
    (void)thiz;
    if (pid <= 0) return;
    kill(-pid, sig);
    kill(pid, sig);
}

JNIEXPORT jint JNICALL
Java_com_macroforge_linux_NativePty_waitFor(JNIEnv *env, jobject thiz, jint pid) {
    (void)env;
    (void)thiz;
    if (pid <= 0) return -1;
    int status = 0;
    while (waitpid(pid, &status, 0) < 0) {
        if (errno != EINTR) return -1;
    }
    if (WIFEXITED(status)) return WEXITSTATUS(status);
    if (WIFSIGNALED(status)) return 128 + WTERMSIG(status);
    return -1;
}
