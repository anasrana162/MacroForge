package com.macroforge.engine

import com.macroforge.data.ComponentNode

/**
 * Pre-computes jump targets for block-structured actions (If/ElseIf/Else/EndIf and Loop/EndLoop)
 * so ActionRunner can execute arbitrary nested control flow cleanly with a program counter.
 */
data class ControlFlowTable(
    /** From an If or ElseIf whose condition was FALSE -> jump to next ElseIf, Else, or EndIf */
    val nextBranchOnFalse: Map<Int, Int>,
    /** From the end of a true branch (when reaching an ElseIf or Else) -> jump to matching EndIf */
    val branchToEndIf: Map<Int, Int>,
    /** From a Loop header (LoopRepeat / LoopWhile) -> matching EndLoop index */
    val loopToEnd: Map<Int, Int>,
    /** From an EndLoop -> matching Loop header index */
    val endToLoop: Map<Int, Int>,
    /** From BreakLoop -> enclosing EndLoop index */
    val breakToEndLoop: Map<Int, Int>,
    /** From ContinueLoop -> enclosing Loop header index */
    val continueToLoop: Map<Int, Int>
)

object ControlFlowCompiler {

    fun compile(actions: List<ComponentNode>): ControlFlowTable {
        val nextBranchOnFalse = mutableMapOf<Int, Int>()
        val branchToEndIf = mutableMapOf<Int, Int>()
        val loopToEnd = mutableMapOf<Int, Int>()
        val endToLoop = mutableMapOf<Int, Int>()
        val breakToEndLoop = mutableMapOf<Int, Int>()
        val continueToLoop = mutableMapOf<Int, Int>()

        // Each if-frame holds indices of [if, else_if..., else?] in order
        val ifStack = ArrayDeque<MutableList<Int>>()
        val loopStack = ArrayDeque<Int>()
        val pendingBreaks = mutableMapOf<Int, MutableList<Int>>()

        for (i in actions.indices) {
            when (actions[i].type) {
                "action.if_clause" -> {
                    ifStack.addLast(mutableListOf(i))
                }
                "action.else_if_clause", "action.else_clause" -> {
                    if (ifStack.isNotEmpty()) {
                        val frame = ifStack.last()
                        val prevCond = frame.last()
                        nextBranchOnFalse[prevCond] = i
                        frame.add(i)
                    }
                }
                "action.end_if" -> {
                    if (ifStack.isNotEmpty()) {
                        val frame = ifStack.removeLast()
                        val lastBranch = frame.last()
                        nextBranchOnFalse[lastBranch] = i
                        for (branchIdx in frame) {
                            branchToEndIf[branchIdx] = i
                        }
                    }
                }
                "action.loop_repeat", "action.loop_while" -> {
                    loopStack.addLast(i)
                    pendingBreaks[i] = mutableListOf()
                }
                "action.break_loop" -> {
                    if (loopStack.isNotEmpty()) {
                        pendingBreaks[loopStack.last()]?.add(i)
                    }
                }
                "action.continue_loop" -> {
                    if (loopStack.isNotEmpty()) {
                        continueToLoop[i] = loopStack.last()
                    }
                }
                "action.end_loop" -> {
                    if (loopStack.isNotEmpty()) {
                        val loopStart = loopStack.removeLast()
                        loopToEnd[loopStart] = i
                        endToLoop[i] = loopStart
                        pendingBreaks.remove(loopStart)?.forEach { bIdx ->
                            breakToEndLoop[bIdx] = i
                        }
                    }
                }
            }
        }

        // Gracefully close any unclosed blocks at end-of-list
        val endIndex = actions.size
        while (ifStack.isNotEmpty()) {
            val frame = ifStack.removeLast()
            nextBranchOnFalse[frame.last()] = endIndex
            for (branchIdx in frame) {
                branchToEndIf[branchIdx] = endIndex
            }
        }
        while (loopStack.isNotEmpty()) {
            val loopStart = loopStack.removeLast()
            loopToEnd[loopStart] = endIndex
            pendingBreaks.remove(loopStart)?.forEach { bIdx ->
                breakToEndLoop[bIdx] = endIndex
            }
        }

        return ControlFlowTable(
            nextBranchOnFalse = nextBranchOnFalse,
            branchToEndIf = branchToEndIf,
            loopToEnd = loopToEnd,
            endToLoop = endToLoop,
            breakToEndLoop = breakToEndLoop,
            continueToLoop = continueToLoop
        )
    }
}
