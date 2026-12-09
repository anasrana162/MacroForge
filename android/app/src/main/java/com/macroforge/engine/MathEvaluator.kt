package com.macroforge.engine

import kotlin.math.abs

/**
 * Safe recursive-descent arithmetic expression evaluator for MacroForge Magic Text [calc=...].
 * Supports +, -, *, /, %, parentheses, unary +/-, and decimal numbers.
 */
object MathEvaluator {

    fun evaluate(expression: String): String? {
        val cleaned = expression.trim()
        if (cleaned.isEmpty()) return null
        return runCatching {
            val parser = Parser(cleaned)
            val result = parser.parseExpression()
            parser.skipSpaces()
            if (!parser.isAtEnd()) return null
            if (result.isNaN() || result.isInfinite()) return null
            formatNumber(result)
        }.getOrNull()
    }

    private fun formatNumber(value: Double): String {
        val rounded = value.toLong()
        return if (abs(value - rounded.toDouble()) < 1e-9) {
            rounded.toString()
        } else {
            String.format(java.util.Locale.US, "%.4f", value).trimEnd('0').trimEnd('.')
        }
    }

    private class Parser(private val src: String) {
        private var pos = 0

        fun isAtEnd(): Boolean = pos >= src.length

        fun skipSpaces() {
            while (pos < src.length && src[pos].isWhitespace()) pos++
        }

        fun parseExpression(): Double {
            var left = parseTerm()
            while (true) {
                skipSpaces()
                if (pos >= src.length) break
                val op = src[pos]
                if (op == '+' || op == '-') {
                    pos++
                    val right = parseTerm()
                    left = if (op == '+') left + right else left - right
                } else {
                    break
                }
            }
            return left
        }

        private fun parseTerm(): Double {
            var left = parseFactor()
            while (true) {
                skipSpaces()
                if (pos >= src.length) break
                val op = src[pos]
                if (op == '*' || op == '/' || op == '%') {
                    pos++
                    val right = parseFactor()
                    left = when (op) {
                        '*' -> left * right
                        '/' -> if (right == 0.0) Double.NaN else left / right
                        '%' -> if (right == 0.0) Double.NaN else left % right
                        else -> left
                    }
                } else {
                    break
                }
            }
            return left
        }

        private fun parseFactor(): Double {
            skipSpaces()
            if (pos >= src.length) throw IllegalArgumentException("Unexpected end")
            val ch = src[pos]
            if (ch == '+') {
                pos++
                return parseFactor()
            }
            if (ch == '-') {
                pos++
                return -parseFactor()
            }
            if (ch == '(') {
                pos++
                val value = parseExpression()
                skipSpaces()
                if (pos >= src.length || src[pos] != ')') {
                    throw IllegalArgumentException("Missing closing parenthesis")
                }
                pos++
                return value
            }
            return parseNumber()
        }

        private fun parseNumber(): Double {
            skipSpaces()
            val start = pos
            var hasDot = false
            while (pos < src.length) {
                val c = src[pos]
                if (c.isDigit()) {
                    pos++
                } else if (c == '.' && !hasDot) {
                    hasDot = true
                    pos++
                } else {
                    break
                }
            }
            if (start == pos) throw IllegalArgumentException("Expected number at $pos")
            return src.substring(start, pos).toDouble()
        }
    }
}
