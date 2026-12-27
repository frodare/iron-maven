import unittest
from urllib.parse import urlsplit

from feeds import device_topics, grill_endpoint, grill_row, probe_rows


class FeedTests(unittest.TestCase):
    now = 1_800_000_000_000

    def test_broker(self):
        self.assertTrue(grill_endpoint(urlsplit("wss://test.iot.us-west-2.amazonaws.com/mqtt?fixture")))
        for uri in ("wss://other.amazonaws.com/mqtt", "wss://test.iot.us-west-2.amazonaws.com/other",
                    "ws://test.iot.us-west-2.amazonaws.com/mqtt", "wss://user@test.iot.eu-west-1.amazonaws.com/mqtt"):
            self.assertFalse(grill_endpoint(urlsplit(uri)))

    def test_probes(self):
        probe = dict(probeColor="probe1", curTemperature=1510, setParams=[dict(setTemperature=1650)])
        msg = dict(serverTimeSecond=self.now//1000-5, cmdData=dict(probes=[None, probe]))
        self.assertEqual(probe_rows(msg, self.now)[0][0], [self.now-5000, 151, None, 165])
        probe.update(setParams=[None], areaTemperature=3)
        self.assertIsNone(probe_rows(msg, self.now)[0][0][3])
        probe.update(cookingState="charging")
        self.assertEqual(probe_rows(msg, self.now), {})
        self.assertEqual(list(device_topics(dict(subTopics=[1, "device/WT02/test/pub"]))), ["device/WT02/test/pub"])

    def test_grill(self):
        status = dict(units=0, probe_con=1, probe=60, grill=100, set=120, pellet_level=67)
        row, pellets = grill_row(dict(status=status), self.now, "F")
        self.assertEqual(row, [self.now, 140, 212, None, 248])
        self.assertEqual(pellets, 67)
        self.assertEqual(grill_row(dict(status=[]), self.now, "F"), (None, None))
        status.update(units=[], time="bad")
        self.assertIsNone(grill_row(dict(status=status), self.now, "F")[0][2])


if __name__ == "__main__":
    unittest.main()
