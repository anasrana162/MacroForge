package com.macroforge

import com.macroforge.data.ComponentNode
import com.macroforge.data.MacroDefinition
import com.macroforge.data.TriggerContext
import com.macroforge.engine.ActionRunner
import com.macroforge.engine.ConstraintEvaluator
import com.macroforge.engine.ControlFlowCompiler
import com.macroforge.engine.MagicTextEvaluator
import com.macroforge.engine.MathEvaluator
import com.macroforge.services.GeofenceMonitor
import com.macroforge.system.WifiHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EngineUnitTest {

    @Test
    fun magicTextResolvesTriggerExtrasLocalVarsAndCalc() {
        val macro = MacroDefinition(
            name = "Battery Alert",
            localVariables = mapOf("threshold" to "15")
        )
        val result = MagicTextEvaluator.evaluate(
            template = "Macro [macro_name]: Battery=[battery]%, double=[calc=[lv=threshold]*2+5], sender=[not_title]",
            context = null,
            db = null,
            macro = macro,
            triggerContext = TriggerContext(
                triggerType = "trigger.notification_received",
                extras = mapOf("not_title" to "Alice")
            ),
            systemOverrides = mapOf("battery" to "14")
        )
        assertEquals("Macro Battery Alert: Battery=14%, double=35, sender=Alice", result)
    }

    @Test
    fun mathEvaluatorHandlesPrecedenceParenthesesAndErrors() {
        assertEquals("14", MathEvaluator.evaluate("2 + 3 * 4"))
        assertEquals("20", MathEvaluator.evaluate("(2 + 3) * 4"))
        assertEquals("2.5", MathEvaluator.evaluate("5 / 2"))
        assertEquals("-7", MathEvaluator.evaluate("-3 - 4"))
        assertNull(MathEvaluator.evaluate("10 / 0"))
        assertNull(MathEvaluator.evaluate("not_math"))
    }

    @Test
    fun controlFlowCompilerLinksNestedIfElseAndLoops() {
        val actions = listOf(
            ComponentNode(type = "action.if_clause"),      // 0
            ComponentNode(type = "action.loop_repeat"),    // 1
            ComponentNode(type = "action.break_loop"),     // 2
            ComponentNode(type = "action.continue_loop"),  // 3
            ComponentNode(type = "action.end_loop"),       // 4
            ComponentNode(type = "action.else_if_clause"), // 5
            ComponentNode(type = "action.log_message"),    // 6
            ComponentNode(type = "action.else_clause"),    // 7
            ComponentNode(type = "action.log_message"),    // 8
            ComponentNode(type = "action.end_if")          // 9
        )
        val table = ControlFlowCompiler.compile(actions)
        assertEquals(5, table.nextBranchOnFalse[0])
        assertEquals(7, table.nextBranchOnFalse[5])
        assertEquals(9, table.nextBranchOnFalse[7])
        assertEquals(9, table.branchToEndIf[0])
        assertEquals(9, table.branchToEndIf[5])
        assertEquals(9, table.branchToEndIf[7])
        assertEquals(4, table.loopToEnd[1])
        assertEquals(1, table.endToLoop[4])
        assertEquals(4, table.breakToEndLoop[2])
        assertEquals(1, table.continueToLoop[3])
    }

    @Test
    fun variableOperationsComputeExpectedResults() {
        assertEquals("6", ActionRunner.computeNextVariableValue("5", "1", "increment"))
        assertEquals("3", ActionRunner.computeNextVariableValue("5", "2", "decrement"))
        assertEquals("false", ActionRunner.computeNextVariableValue("true", "", "toggle_boolean"))
        assertEquals("true", ActionRunner.computeNextVariableValue("false", "", "toggle_boolean"))
        assertEquals("hello world", ActionRunner.computeNextVariableValue("hello ", "world", "append"))
    }

    @Test
    fun constraintTimeRangeHandlesOvernightAndDaytime() {
        assertTrue(ConstraintEvaluator.isMinutesInRange(1380, 1320, 420))
        assertTrue(ConstraintEvaluator.isMinutesInRange(180, 1320, 420))
        assertFalse(ConstraintEvaluator.isMinutesInRange(720, 1320, 420))
        assertTrue(ConstraintEvaluator.isMinutesInRange(600, 540, 1020))
        assertFalse(ConstraintEvaluator.isMinutesInRange(1100, 540, 1020))
    }

    @Test
    fun constraintCompareStringsAndNumbers() {
        assertTrue(ConstraintEvaluator.compareStringsOrNumbers("42", "50", "<"))
        assertTrue(ConstraintEvaluator.compareStringsOrNumbers("Hello World", "world", "contains"))
        assertFalse(ConstraintEvaluator.compareStringsOrNumbers("10", "20", ">"))
    }

    @Test
    fun macroJsonRoundTripPreservesActionBlockParams() {
        val original = MacroDefinition(
            name = "Alert Block",
            isActionBlock = true,
            actionBlockInputs = listOf("msg", "level"),
            actionBlockOutputs = listOf("status"),
            actions = listOf(ComponentNode(type = "action.log_message", config = mapOf("message" to "[lv=msg]")))
        )
        val parsed = MacroDefinition.fromJson(original.toJson())
        assertTrue(parsed.isActionBlock)
        assertEquals(listOf("msg", "level"), parsed.actionBlockInputs)
        assertEquals(listOf("status"), parsed.actionBlockOutputs)
    }

    @Test
    fun wifiSsidCleaningAndMultiFilterMatching() {
        assertEquals("Office_5G", WifiHelper.cleanSsid("\"Office_5G\""))
        assertEquals("", WifiHelper.cleanSsid("<unknown ssid>"))
        assertTrue(WifiHelper.matchesSsidFilter("Office_5G", "Home_WiFi, office_5g"))
        assertFalse(WifiHelper.matchesSsidFilter("CoffeeShop", "Home_WiFi, Office_5G"))
        assertTrue(WifiHelper.matchesSsidFilter("Anything", ""))
    }

    @Test
    fun geofenceHaversineDistanceIsAccurate() {
        // ~111 meters for 0.001 degree latitude
        val d = GeofenceMonitor.distanceMeters(24.8607, 67.0011, 24.8617, 67.0011)
        assertTrue(d in 105.0..118.0)
        assertEquals(0.0, GeofenceMonitor.distanceMeters(24.8607, 67.0011, 24.8607, 67.0011), 0.001)
    }
}
